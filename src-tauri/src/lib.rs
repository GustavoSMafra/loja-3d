use tauri::Manager;
use tauri_plugin_sql::{Migration, MigrationKind};

/// Grava o arquivo de backup no caminho escolhido pelo usuário no diálogo "Salvar".
#[tauri::command]
fn write_text_file(path: String, contents: String) -> Result<(), String> {
    std::fs::write(&path, contents).map_err(|e| e.to_string())
}

/// Lê o arquivo de backup escolhido pelo usuário no diálogo "Abrir".
#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| e.to_string())
}

// ---------- anexos (fotos e modelos 3D) ----------

fn files_dir(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("files");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// Aceita só o nome gerado pelo app (sem pastas), para não sair da pasta de anexos.
fn stored_path(app: &tauri::AppHandle, stored: &str) -> Result<std::path::PathBuf, String> {
    if stored.is_empty() || stored.contains(['/', '\\']) || stored.contains("..") {
        return Err("nome de arquivo inválido".into());
    }
    Ok(files_dir(app)?.join(stored))
}

#[derive(serde::Serialize)]
struct Imported {
    stored: String,
    name: String,
    size: u64,
}

/// Copia os arquivos escolhidos para a pasta de dados do app.
#[tauri::command]
fn import_files(app: tauri::AppHandle, paths: Vec<String>) -> Result<Vec<Imported>, String> {
    let dir = files_dir(&app)?;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let mut out = Vec::new();
    for (i, p) in paths.iter().enumerate() {
        let src = std::path::Path::new(p);
        let name = src
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("arquivo")
            .to_string();
        let ext = src.extension().and_then(|e| e.to_str()).unwrap_or("bin");
        let ext: String = ext.chars().filter(|c| c.is_ascii_alphanumeric()).collect();
        let stored = format!("{stamp:x}-{i}.{ext}");
        let size = std::fs::copy(src, dir.join(&stored)).map_err(|e| format!("{name}: {e}"))?;
        out.push(Imported { stored, name, size });
    }
    Ok(out)
}

#[tauri::command]
fn read_stored_file(app: tauri::AppHandle, stored: String) -> Result<tauri::ipc::Response, String> {
    let bytes = std::fs::read(stored_path(&app, &stored)?).map_err(|e| e.to_string())?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
fn delete_stored_file(app: tauri::AppHandle, stored: String) -> Result<(), String> {
    let path = stored_path(&app, &stored)?;
    if path.exists() {
        std::fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Salva uma cópia do anexo no caminho escolhido ("Salvar como").
#[tauri::command]
fn export_stored_file(app: tauri::AppHandle, stored: String, dest: String) -> Result<(), String> {
    std::fs::copy(stored_path(&app, &stored)?, dest)
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// Abre o anexo no programa padrão do sistema (ex.: fatiador para .3mf/.stl).
#[tauri::command]
fn open_stored_file(app: tauri::AppHandle, stored: String, name: String) -> Result<(), String> {
    // Abre uma cópia com o nome original, para o programa mostrar o nome certo.
    let tmp = std::env::temp_dir().join("loja3d-abrir");
    std::fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
    let safe: String = name
        .chars()
        .map(|c| if c.is_alphanumeric() || " ._-()".contains(c) { c } else { '_' })
        .collect();
    let dest = tmp.join(safe);
    std::fs::copy(stored_path(&app, &stored)?, &dest).map_err(|e| e.to_string())?;
    #[cfg(target_os = "windows")]
    let mut cmd = {
        let mut c = std::process::Command::new("explorer");
        c.arg(&dest);
        c
    };
    #[cfg(target_os = "macos")]
    let mut cmd = {
        let mut c = std::process::Command::new("open");
        c.arg(&dest);
        c
    };
    #[cfg(all(unix, not(target_os = "macos")))]
    let mut cmd = {
        let mut c = std::process::Command::new("xdg-open");
        c.arg(&dest);
        c
    };
    cmd.spawn().map(|_| ()).map_err(|e| e.to_string())
}

// ---------- backup completo (.zip com dados + anexos) ----------

/// Gera o .zip: `backup.json` + `files/<anexo>` para cada arquivo existente.
#[tauri::command]
fn export_backup(app: tauri::AppHandle, dest: String, json: String, files: Vec<String>) -> Result<(), String> {
    use std::io::Write;
    let opts = zip::write::SimpleFileOptions::default();
    let out = std::fs::File::create(&dest).map_err(|e| e.to_string())?;
    let mut zip = zip::ZipWriter::new(out);
    zip.start_file("backup.json", opts).map_err(|e| e.to_string())?;
    zip.write_all(json.as_bytes()).map_err(|e| e.to_string())?;
    for stored in files {
        let path = stored_path(&app, &stored)?;
        if !path.exists() {
            continue;
        }
        let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
        zip.start_file(format!("files/{stored}"), opts).map_err(|e| e.to_string())?;
        zip.write_all(&bytes).map_err(|e| e.to_string())?;
    }
    zip.finish().map_err(|e| e.to_string())?;
    Ok(())
}

/// Lê o .zip, copia os anexos para a pasta do app e devolve o JSON dos dados.
#[tauri::command]
fn import_backup(app: tauri::AppHandle, path: String) -> Result<String, String> {
    use std::io::Read;
    let file = std::fs::File::open(&path).map_err(|e| e.to_string())?;
    let mut zip = zip::ZipArchive::new(file).map_err(|_| "Este arquivo não é um backup válido da Lumeli Ateliê.".to_string())?;
    let mut json = String::new();
    zip.by_name("backup.json")
        .map_err(|_| "Este arquivo não é um backup válido da Lumeli Ateliê.".to_string())?
        .read_to_string(&mut json)
        .map_err(|e| e.to_string())?;
    for i in 0..zip.len() {
        let mut entry = zip.by_index(i).map_err(|e| e.to_string())?;
        let Some(stored) = entry.name().strip_prefix("files/").map(str::to_string) else {
            continue;
        };
        if stored.is_empty() {
            continue;
        }
        let dest = stored_path(&app, &stored)?;
        let mut buf = Vec::new();
        entry.read_to_end(&mut buf).map_err(|e| e.to_string())?;
        std::fs::write(dest, buf).map_err(|e| e.to_string())?;
    }
    Ok(json)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![
        Migration {
            version: 1,
            description: "create_tables",
            sql: "CREATE TABLE IF NOT EXISTS kv (id TEXT PRIMARY KEY, data TEXT NOT NULL);
              CREATE TABLE IF NOT EXISTS materials (id TEXT PRIMARY KEY, data TEXT NOT NULL);
              CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, data TEXT NOT NULL);",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "create_sales",
            sql: "CREATE TABLE IF NOT EXISTS sales (id TEXT PRIMARY KEY, data TEXT NOT NULL);",
            kind: MigrationKind::Up,
        },
    ];

    tauri::Builder::default()
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:loja3d.db", migrations)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            write_text_file,
            read_text_file,
            import_files,
            read_stored_file,
            delete_stored_file,
            export_stored_file,
            open_stored_file,
            export_backup,
            import_backup
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o aplicativo");
}
