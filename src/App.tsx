import { useEffect, useState, type ReactNode } from "react";
import "./App.css";
import logo from "./assets/logo.png";
import * as store from "./lib/store";
import { deleteStored, filesSupported } from "./lib/files";
import { confirmDialog, exportBackup, pickBackup } from "./lib/system";
import type { AppData, Attachment, Channel, Material, Product, Sale, Settings } from "./lib/types";
import { IconChevron, IconInventory, IconMaterials, IconProducts, IconSales, IconSettings } from "./components/Icons";
import { MaterialsPage } from "./pages/MaterialsPage";
import { ProductEditor } from "./pages/ProductEditor";
import { ProductsPage } from "./pages/ProductsPage";
import { SalesPage } from "./pages/SalesPage";
import { SettingsPage } from "./pages/SettingsPage";

type View = { page: "products" } | { page: "product"; id: string } | { page: "materials" } | { page: "settings" } | { page: "sales" };

/** Menu: grupos (pai) com submenus. Para criar outro grupo, basta adicionar aqui. */
const NAV: {
  id: string;
  label: string;
  icon: ReactNode;
  items: { page: "products" | "materials" | "settings" | "sales"; label: string; icon: ReactNode }[];
}[] = [
  {
    id: "inventory",
    label: "Inventário",
    icon: <IconInventory />,
    items: [
      { page: "products", label: "Produtos", icon: <IconProducts /> },
      { page: "materials", label: "Materiais", icon: <IconMaterials /> },
      { page: "settings", label: "Configurações dos produtos", icon: <IconSettings /> },
    ],
  },
  {
    id: "sales",
    label: "Vendas",
    icon: <IconSales />,
    items: [{ page: "sales", label: "Dashboard vendas", icon: <IconSales /> }],
  },
];

export default function App() {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("loja3d:sidebarCollapsed") === "1");
  const toggleSidebar = () =>
    setCollapsed((c) => {
      localStorage.setItem("loja3d:sidebarCollapsed", c ? "0" : "1");
      return !c;
    });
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
      photos: [],
      models: [],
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
    const copy: Product = {
      ...p,
      id: crypto.randomUUID(),
      name: `${p.name} (cópia)`,
      materials: p.materials.map((u) => ({ ...u })),
      // arquivos compartilhados com o original: só saem do disco quando nenhum produto usa mais
      photos: p.photos.map((a) => ({ ...a, id: crypto.randomUUID() })),
      models: p.models.map((a) => ({ ...a, id: crypto.randomUUID() })),
    };
    saveProduct(copy);
    setView({ page: "product", id: copy.id });
    setToast({ text: "Produto duplicado" });
  };

  /** Apaga do disco os arquivos que nenhum produto usa mais. */
  const cleanupFiles = (files: Attachment[], products: Product[]) => {
    if (!filesSupported) return;
    const inUse = new Set(products.flatMap((p) => [...p.photos, ...p.models].map((a) => a.stored)));
    for (const stored of new Set(files.map((a) => a.stored))) {
      if (!inUse.has(stored)) deleteStored(stored).catch(() => {});
    }
  };

  /** Anexos removidos de um produto aberto (o estado ainda tem os arquivos antigos). */
  const filesRemovedFrom = (p: Product, files: Attachment[]) => {
    const ids = new Set(files.map((a) => a.id));
    const others = data.products.map((x) =>
      x.id === p.id
        ? { ...x, photos: x.photos.filter((a) => !ids.has(a.id)), models: x.models.filter((a) => !ids.has(a.id)) }
        : x,
    );
    cleanupFiles(files, others);
  };

  const removeProduct = async (p: Product) => {
    if (!(await confirmDialog(`Excluir o produto "${p.name || "sem nome"}"? Isso não pode ser desfeito.`))) return;
    const rest = data.products.filter((x) => x.id !== p.id);
    setData((d) => d && { ...d, products: rest });
    store.deleteProduct(p.id);
    cleanupFiles([...p.photos, ...p.models], rest);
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

  const saveSale = (v: Sale) => {
    setData((d) => d && { ...d, sales: upsert(d.sales, v) });
    store.saveSale(v);
  };

  const removeSale = async (v: Sale) => {
    if (!(await confirmDialog(`Excluir a venda de "${v.customer || "sem cliente"}"?`))) return;
    setData((d) => d && { ...d, sales: d.sales.filter((x) => x.id !== v.id) });
    store.deleteSale(v.id);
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
  const activeNav = view.page === "product" ? "products" : view.page;

  return (
    <div className={`app${collapsed ? " collapsed" : ""}`}>
      <aside className="sidebar">
        <button
          className={`edge-toggle${collapsed ? " collapsed" : ""}`}
          onClick={toggleSidebar}
          title={collapsed ? "Expandir menu" : "Recolher menu"}
          aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
        >
          <IconChevron size={18} />
        </button>
        <div className="brand">
          <img className="logo-img" src={logo} alt="" />
          <span className="label">Lumeli Ateliê</span>
        </div>
        <nav>
          {NAV.map((g) => {
            const isOpen = collapsed || (open[g.id] ?? true);
            const hasActive = g.items.some((i) => i.page === activeNav);
            return (
              <div key={g.id} className="nav-group">
                <button
                  className={`nav-parent${hasActive ? " has-active" : ""}`}
                  aria-expanded={isOpen}
                  onClick={() => setOpen((o) => ({ ...o, [g.id]: !isOpen }))}
                >
                  <span className={`chev${isOpen ? " open" : ""}`}>
                    <IconChevron size={16} />
                  </span>
                  <span className="label">{g.label}</span>
                </button>
                {isOpen && (
                  <div className="nav-children">
                    {g.items.map((i) => (
                      <button
                        key={i.page}
                        className={activeNav === i.page ? "active" : ""}
                        onClick={() => setView({ page: i.page } as View)}
                        title={i.label}
                      >
                        <span className="ico">{i.icon}</span>
                        <span className="label">{i.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <div className="muted small label">Salvamento automático</div>
        </div>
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
              onFilesRemoved={(files) => filesRemovedFrom(current, files)}
              onError={(text) => setToast({ text, error: true })}
            />
          ) : (
            <div className="page">Produto não encontrado.</div>
          ))}
        {view.page === "materials" && <MaterialsPage data={data} onSave={saveMaterial} onDelete={removeMaterial} />}
        {view.page === "sales" && <SalesPage data={data} onSave={saveSale} onDelete={removeSale} />}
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
