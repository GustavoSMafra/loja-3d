import { useEffect, useState } from "react";
import "./App.css";
import * as store from "./lib/store";
import { confirmDialog, exportBackup, pickBackup } from "./lib/system";
import type { AppData, Channel, Material, Product, Settings } from "./lib/types";
import { MaterialsPage } from "./pages/MaterialsPage";
import { ProductEditor } from "./pages/ProductEditor";
import { ProductsPage } from "./pages/ProductsPage";
import { SettingsPage } from "./pages/SettingsPage";

type View = { page: "products" } | { page: "product"; id: string } | { page: "materials" } | { page: "settings" };

export default function App() {
  const [data, setData] = useState<AppData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ page: "products" });
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    store.setSaveErrorHandler((text) => setToast({ text, error: true }));
    store.loadAll().then(setData, (e) => setLoadError(String(e)));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.error ? 8000 : 3000);
    return () => clearTimeout(t);
  }, [toast]);

  if (loadError) {
    return (
      <div className="center-screen">
        <h2>Não foi possível abrir os dados</h2>
        <pre>{loadError}</pre>
      </div>
    );
  }
  if (!data) return <div className="center-screen muted">Carregando…</div>;

  // ---------- ações ----------
  const upsert = <T extends { id: string }>(list: T[], item: T) =>
    list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

  const saveProduct = (p: Product) => {
    const np = { ...p, updatedAt: Date.now() };
    setData((d) => d && { ...d, products: upsert(d.products, np) });
    store.saveProduct(np);
  };

  const newProduct = () => {
    const s = data.settings;
    const p: Product = {
      id: crypto.randomUUID(),
      name: "",
      channelId: s.defaultChannelId,
      quantity: 1,
      filamentId: s.defaultFilamentId,
      gramsPerUnit: 0,
      printHoursPerUnit: 0,
      sandHours: 0,
      finishHours: 0,
      materials: s.defaultPackaging.map((u) => ({ ...u })),
      extraCost: 0,
      margin: null,
      failureRate: null,
      discount: 0,
      notes: "",
      updatedAt: Date.now(),
    };
    saveProduct(p);
    setView({ page: "product", id: p.id });
  };

  const duplicateProduct = (p: Product) => {
    const copy = { ...p, id: crypto.randomUUID(), name: `${p.name} (cópia)`, materials: p.materials.map((u) => ({ ...u })) };
    saveProduct(copy);
    setView({ page: "product", id: copy.id });
    setToast({ text: "Produto duplicado" });
  };

  const removeProduct = async (p: Product) => {
    if (!(await confirmDialog(`Excluir o produto "${p.name || "sem nome"}"? Isso não pode ser desfeito.`))) return;
    setData((d) => d && { ...d, products: d.products.filter((x) => x.id !== p.id) });
    store.deleteProduct(p.id);
    setView({ page: "products" });
  };

  const saveMaterial = (m: Material) => {
    setData((d) => d && { ...d, materials: upsert(d.materials, m) });
    store.saveMaterial(m);
  };

  const removeMaterial = async (m: Material) => {
    const usedBy = data.products.filter((p) => p.filamentId === m.id || p.materials.some((u) => u.materialId === m.id));
    const msg = usedBy.length
      ? `"${m.name}" é usado em ${usedBy.length} produto(s). Se excluir, ele sai do cálculo desses produtos. Excluir mesmo assim?`
      : `Excluir "${m.name || "material sem nome"}"?`;
    if (!(await confirmDialog(msg))) return;
    setData((d) => d && { ...d, materials: d.materials.filter((x) => x.id !== m.id) });
    store.deleteMaterial(m.id);
  };

  const saveSettings = (s: Settings) => {
    setData((d) => d && { ...d, settings: s });
    store.saveSettings(s);
  };

  const removeChannel = async (ch: Channel) => {
    const s = data.settings;
    const fallback = s.channels.find((c) => c.id !== ch.id);
    if (!fallback) return;
    const used = data.products.filter((p) => p.channelId === ch.id);
    const msg = used.length
      ? `${used.length} produto(s) usam "${ch.name}" e passarão para "${fallback.name}". Excluir o canal?`
      : `Excluir o canal "${ch.name}"?`;
    if (!(await confirmDialog(msg))) return;
    for (const p of used) saveProduct({ ...p, channelId: fallback.id });
    saveSettings({
      ...s,
      channels: s.channels.filter((c) => c.id !== ch.id),
      defaultChannelId: s.defaultChannelId === ch.id ? fallback.id : s.defaultChannelId,
    });
  };

  const doExport = async () => {
    try {
      if (await exportBackup(data)) setToast({ text: "Backup exportado" });
    } catch (e) {
      setToast({ text: `Erro ao exportar: ${e}`, error: true });
    }
  };

  const doImport = async () => {
    try {
      const d = await pickBackup();
      if (!d) return;
      const ok = await confirmDialog(
        `Restaurar este backup (${d.products.length} produtos, ${d.materials.length} materiais)? Os dados atuais serão substituídos.`,
      );
      if (!ok) return;
      await store.replaceAll(d);
      setData(d);
      setView({ page: "products" });
      setToast({ text: "Backup restaurado" });
    } catch (e) {
      setToast({ text: `Erro ao restaurar: ${e instanceof Error ? e.message : e}`, error: true });
    }
  };

  // ---------- tela ----------
  const current = view.page === "product" ? data.products.find((p) => p.id === view.id) : undefined;
  const nav: { page: View["page"]; label: string }[] = [
    { page: "products", label: "Produtos" },
    { page: "materials", label: "Materiais" },
    { page: "settings", label: "Configurações" },
  ];
  const activeNav = view.page === "product" ? "products" : view.page;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="logo">◆</span> Loja 3D
        </div>
        <nav>
          {nav.map((n) => (
            <button
              key={n.page}
              className={activeNav === n.page ? "active" : ""}
              onClick={() => setView({ page: n.page } as View)}
            >
              {n.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot muted small">Salvamento automático</div>
      </aside>

      <main className="main">
        {view.page === "products" && (
          <ProductsPage data={data} onOpen={(id) => setView({ page: "product", id })} onNew={newProduct} />
        )}
        {view.page === "product" &&
          (current ? (
            <ProductEditor
              key={current.id}
              product={current}
              data={data}
              onChange={saveProduct}
              onBack={() => setView({ page: "products" })}
              onDuplicate={() => duplicateProduct(current)}
              onDelete={() => removeProduct(current)}
            />
          ) : (
            <div className="page">Produto não encontrado.</div>
          ))}
        {view.page === "materials" && <MaterialsPage data={data} onSave={saveMaterial} onDelete={removeMaterial} />}
        {view.page === "settings" && (
          <SettingsPage
            data={data}
            onChange={saveSettings}
            onExport={doExport}
            onImport={doImport}
            onRemoveChannel={removeChannel}
          />
        )}
      </main>

      {toast && <div className={toast.error ? "toast error" : "toast"}>{toast.text}</div>}
    </div>
  );
}
