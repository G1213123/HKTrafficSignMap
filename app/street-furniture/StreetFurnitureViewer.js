'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Ruler, Trash2 } from 'lucide-react';
import { useI18n } from '../components/I18nProvider';
import { HYD_MODELS } from './models/catalogModels.js';
import { HyDSceneManager } from './viewer/sceneManager.js';
import { CATEGORY_ZH, formatDrawingNo, resolveActivePdfLink } from './utils.js';
import DRAWING_LINKS from './drawingLinks.json';

const DEFAULT_CONCRETE_OPACITY_BY_MODEL = {
  h1105: 35,
};

function buildInitialParamsMap() {
  const map = {};
  for (const m of HYD_MODELS) {
    map[m.id] = Object.fromEntries(m.params.map((p) => [p.key, p.default]));
  }
  return map;
}

function normalizeModelParams(model, candidateParams) {
  const next = { ...candidateParams };
  for (const p of model.params || []) {
    if (p.type !== 'select' || !Array.isArray(p.options)) continue;
    const visibleOptions = p.options.filter((opt) => !opt.showWhen || opt.showWhen(next));
    if (visibleOptions.length === 0) continue;
    const current = next[p.key] ?? p.default;
    const isValid = visibleOptions.some((opt) => String(opt.value) === String(current));
    if (!isValid) {
      next[p.key] = visibleOptions[0].value;
    }
  }
  return next;
}

export default function StreetFurnitureViewer() {
  const { t, locale } = useI18n();
  const searchParams = useSearchParams();
  const initialModelParam = searchParams.get('model');

  const initialModelId = useMemo(() => {
    if (initialModelParam && HYD_MODELS.some((m) => m.id === initialModelParam)) {
      return initialModelParam;
    }
    return HYD_MODELS[0].id;
  }, [initialModelParam]);

  const [activeModelId, setActiveModelId] = useState(initialModelId);
  const [paramsByModel, setParamsByModel] = useState(buildInitialParamsMap);
  const [modelSearch, setModelSearch] = useState('');
  const [footingsVisible, setFootingsVisible] = useState(true);
  const [roadsideVisible, setRoadsideVisible] = useState(false);
  const [bboxVisible, setBboxVisible] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [isMeasuring, setIsMeasuring] = useState(false);
  const [measureState, setMeasureState] = useState({ count: 0, stats: null });
  const [concreteOpacity, setConcreteOpacity] = useState(
    () => DEFAULT_CONCRETE_OPACITY_BY_MODEL[initialModelId] ?? 100
  );
  const [hiddenCount, setHiddenCount] = useState(0);
  // Left catalogue drawer stays collapsed by default — users browse the visual catalogue in /sign-index
  const [leftDrawerOpen, setLeftDrawerOpen] = useState(false);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState('controls'); // 'controls' | 'specs'
  const [exportOpen, setExportOpen] = useState(false);
  const [exportPos, setExportPos] = useState({ top: 122, right: 12 });

  const [hudState, setHudState] = useState({ summary: '', dims: '' });
  const [hoverInfo, setHoverInfo] = useState(null);
  const [selectedInfo, setSelectedInfo] = useState(null);
  const [selectedPos, setSelectedPos] = useState({ x: 0, y: 0, visible: false });
  const [contextMenu, setContextMenu] = useState(null);

  const canvasContainerRef = useRef(null);
  const sceneMgrRef = useRef(null);
  const contextMenuElRef = useRef(null);
  const exportWrapRef = useRef(null);
  const exportMenuRef = useRef(null);
  const shouldRefitRef = useRef(true);
  const contextOpenRef = useRef(false);

  const activeIndex = useMemo(
    () => Math.max(0, HYD_MODELS.findIndex((m) => m.id === activeModelId)),
    [activeModelId]
  );
  const activeModel = HYD_MODELS[activeIndex] || HYD_MODELS[0];
  const activeParams = paramsByModel[activeModel.id] || {};
  const activeDrawingLinks = DRAWING_LINKS[activeModel.id] || [];
  const activePdfLink = useMemo(
    () => resolveActivePdfLink(activeModel, activeParams, hudState.summary, activeDrawingLinks),
    [activeModel, activeParams, hudState.summary, activeDrawingLinks]
  );
  const catLabel = (cat) => (locale === 'zh' ? CATEGORY_ZH[cat] || cat : cat);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= 960) {
      setRightSidebarOpen(false);
    }
  }, []);

  useEffect(() => {
    if (initialModelParam && HYD_MODELS.some((m) => m.id === initialModelParam)) {
      shouldRefitRef.current = true;
      setActiveModelId(initialModelParam);
      const nextOpacity = DEFAULT_CONCRETE_OPACITY_BY_MODEL[initialModelParam] ?? 100;
      setConcreteOpacity(nextOpacity);
      sceneMgrRef.current?.setConcreteOpacity(nextOpacity);
    }
  }, [initialModelParam]);

  useEffect(() => {
    const container = canvasContainerRef.current;
    if (!container) return undefined;

    const mgr = new HyDSceneManager(container, {
      onSelect(info) {
        if (!info) {
          setSelectedInfo(null);
          return;
        }
        setHoverInfo(null);
        setSelectedInfo(info);
      },
      onTooltipPos({ x, y, visible }) {
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        setSelectedPos({
          x: Math.max(135, Math.min(cw - 135, x)),
          y: Math.max(120, Math.min(ch - 75, y)),
          visible,
        });
      },
      onHover(info) {
        if (!info || contextOpenRef.current) {
          setHoverInfo(null);
          return;
        }
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        setHoverInfo({
          ...info,
          left: Math.max(8, Math.min(cw - 245, info.x + 14)),
          top: Math.max(8, Math.min(ch - 65, info.y + 14)),
        });
      },
      onContextMenu(info) {
        if (!info) {
          contextOpenRef.current = false;
          setContextMenu(null);
          return;
        }
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        contextOpenRef.current = true;
        setHoverInfo(null);
        setContextMenu({
          ...info,
          left: Math.max(8, Math.min(cw - 228, info.x)),
          top: Math.max(8, Math.min(ch - 148, info.y)),
        });
      },
      onHiddenCountChange(count) {
        setHiddenCount(count);
      },
      onMeasureChange({ active, count, stats }) {
        setIsMeasuring(Boolean(active));
        setMeasureState({ count: count || 0, stats: stats || null });
      },
    });

    sceneMgrRef.current = mgr;

    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const syncTheme = () => mgr.setTheme(mq?.matches ? 'dark' : 'light');
    syncTheme();
    mq?.addEventListener?.('change', syncTheme);

    mgr.setFootingsVisible(footingsVisible);
    mgr.setRoadsideVisible(roadsideVisible);
    mgr.setBoundingBoxVisible(bboxVisible);
    mgr.setWireframe(wireframe);
    mgr.setConcreteOpacity(concreteOpacity);

    const onPointerDown = (e) => {
      if (
        contextMenuElRef.current &&
        !contextMenuElRef.current.contains(e.target) &&
        e.button !== 2
      ) {
        contextOpenRef.current = false;
        setContextMenu(null);
      }
      if (
        exportWrapRef.current &&
        !exportWrapRef.current.contains(e.target) &&
        !(exportMenuRef.current && exportMenuRef.current.contains(e.target))
      ) {
        setExportOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        mgr.setMeasuring(false);
        mgr.clearSelection();
        contextOpenRef.current = false;
        setContextMenu(null);
        setExportOpen(false);
        setLeftDrawerOpen(false);
      }
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      mq?.removeEventListener?.('change', syncTheme);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      mgr._ro?.disconnect?.();
      if (mgr._raf) cancelAnimationFrame(mgr._raf);
      mgr.renderer?.dispose?.();
      container.innerHTML = '';
      sceneMgrRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const mgr = sceneMgrRef.current;
    if (!mgr) return;
    const refit = shouldRefitRef.current;
    shouldRefitRef.current = false;
    const built = mgr.setModel(activeModel, activeParams, refit);
    const d = built.dimensionsMm;
    setHudState({
      summary: built.summary || '',
      dims: `${Math.round(d.length)} × ${Math.round(d.width)} × ${Math.round(d.height)} mm`,
    });
  }, [activeModel, activeParams]);

  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('model', activeModelId);
      window.history.replaceState(null, '', url.toString());
    } catch {
      // Ignore history errors
    }
  }, [activeModelId]);

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    return HYD_MODELS.filter(
      (m) =>
        !q ||
        m.drawingNo.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
    );
  }, [modelSearch]);

  const groupedModels = useMemo(() => {
    const map = new Map();
    for (const m of filteredModels) {
      if (!map.has(m.category)) map.set(m.category, []);
      map.get(m.category).push(m);
    }
    return [...map.entries()];
  }, [filteredModels]);

  const visibleParams = useMemo(
    () => (activeModel.params || []).filter((p) => !p.showWhen || p.showWhen(activeParams)),
    [activeModel, activeParams]
  );

  function handleSelectModel(modelId) {
    shouldRefitRef.current = true;
    setActiveModelId(modelId);
    const nextOpacity = DEFAULT_CONCRETE_OPACITY_BY_MODEL[modelId] ?? 100;
    setConcreteOpacity(nextOpacity);
    sceneMgrRef.current?.setConcreteOpacity(nextOpacity);
    setLeftDrawerOpen(false);
  }

  function stepModel(delta) {
    const nextIdx = (activeIndex + delta + HYD_MODELS.length) % HYD_MODELS.length;
    handleSelectModel(HYD_MODELS[nextIdx].id);
  }

  function updateParam(key, value) {
    shouldRefitRef.current = false;
    setParamsByModel((prev) => ({
      ...prev,
      [activeModel.id]: normalizeModelParams(activeModel, {
        ...prev[activeModel.id],
        [key]: value,
      }),
    }));
  }

  function resetParams() {
    shouldRefitRef.current = false;
    setParamsByModel((prev) => ({
      ...prev,
      [activeModel.id]: Object.fromEntries(activeModel.params.map((p) => [p.key, p.default])),
    }));
  }

  const hasNonDefaultParams = useMemo(
    () =>
      (activeModel.params || []).some(
        (p) => String(activeParams[p.key] ?? p.default) !== String(p.default)
      ),
    [activeModel, activeParams]
  );

  return (
    <div className="sf-viewer-shell">
      <header className="sf-subbar">
        <div className="sf-subbar-left">
          <Link href="/sign-index?tab=streetfurniture" className="sf-back-link" title={t('Street Furniture')}>
            <span aria-hidden="true">←</span>
            <span className="sf-hide-xs">{t('Index')}</span>
          </Link>

          <button
            type="button"
            className={`sf-drawer-trigger${leftDrawerOpen ? ' active' : ''}`}
            onClick={() =>
              setLeftDrawerOpen((prev) => {
                const next = !prev;
                if (next && window.innerWidth <= 960) setRightSidebarOpen(false);
                return next;
              })
            }
            aria-expanded={leftDrawerOpen}
            title="Switch model"
          >
            <span aria-hidden="true">☰</span>
            <span className="sf-hide-sm">Models</span>
          </button>

          <div className="sf-subbar-model">
            <span className="sf-subbar-code">{formatDrawingNo(activeModel.drawingNo)}</span>
            <h1 className="sf-subbar-title" title={activeModel.title}>
              {activeModel.title}
            </h1>
          </div>

          <div className="sf-stepper" role="group" aria-label="Previous or next model">
            <button
              type="button"
              className="sf-step-btn"
              onClick={() => stepModel(-1)}
              title="Previous model"
              aria-label="Previous model"
            >
              ‹
            </button>
            <button
              type="button"
              className="sf-step-btn"
              onClick={() => stepModel(1)}
              title="Next model"
              aria-label="Next model"
            >
              ›
            </button>
          </div>
        </div>

        <div className="sf-subbar-right">
          <div className="sf-export-wrap" ref={exportWrapRef}>
            <button
              type="button"
              className={`sf-export-trigger${exportOpen ? ' active' : ''}`}
              onClick={() => {
                if (!exportOpen && exportWrapRef.current) {
                  const rect = exportWrapRef.current.getBoundingClientRect();
                  setExportPos({
                    top: Math.round(rect.bottom + 6),
                    right: Math.max(8, Math.round(window.innerWidth - rect.right)),
                  });
                }
                setExportOpen((prev) => !prev);
              }}
              aria-expanded={exportOpen}
              aria-haspopup="menu"
            >
              <span>{t('Export 3D')}</span>
              <span className="sf-caret" aria-hidden="true">▾</span>
            </button>
          </div>

          <button
            type="button"
            className={`sf-drawer-trigger${rightSidebarOpen ? ' active' : ''}`}
            onClick={() =>
              setRightSidebarOpen((prev) => {
                const next = !prev;
                if (next && window.innerWidth <= 960) setLeftDrawerOpen(false);
                return next;
              })
            }
            aria-expanded={rightSidebarOpen}
            title="Toggle inspector panel"
          >
            <span aria-hidden="true">⚙</span>
            <span className="sf-hide-sm">Panel</span>
          </button>
        </div>
      </header>

      <main className={`sf-workspace${rightSidebarOpen ? '' : ' right-collapsed'}`}>
        {/* Floating Quick-Switch Catalogue Drawer (overlay — never crushes the 3D canvas) */}
        <div
          className={`sf-drawer-backdrop${leftDrawerOpen ? ' visible' : ''}`}
          onClick={() => setLeftDrawerOpen(false)}
          aria-hidden="true"
        />
        <aside className={`sf-left-drawer${leftDrawerOpen ? ' open' : ''}`} aria-hidden={!leftDrawerOpen}>
          <div className="sf-panel-header">
            <div className="sf-panel-title-row">
              <h2>Switch Model</h2>
              <span className="sf-pill">{filteredModels.length}</span>
            </div>
            <button
              className="sf-panel-collapse-btn"
              type="button"
              aria-label="Close model switcher"
              onClick={() => setLeftDrawerOpen(false)}
            >
              ×
            </button>
          </div>
          <div className="sf-search-wrap">
            <input
              type="search"
              placeholder="Filter by title or drawing no..."
              value={modelSearch}
              onChange={(e) => setModelSearch(e.target.value)}
            />
          </div>
          <div className="sf-model-list">
            {groupedModels.length > 0 ? (
              groupedModels.map(([cat, items]) => (
                <div key={cat} className="sf-cat-section">
                  <div className="sf-cat-group-label">
                    <span>{catLabel(cat)}</span>
                    <span className="sf-cat-count">{items.length}</span>
                  </div>
                  {items.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`sf-model-item${m.id === activeModel.id ? ' active' : ''}`}
                      onClick={() => handleSelectModel(m.id)}
                    >
                      <span className="sf-model-title">{m.title}</span>
                      <span className="sf-model-code">{formatDrawingNo(m.drawingNo)}</span>
                    </button>
                  ))}
                </div>
              ))
            ) : (
              <div className="sf-empty-state">No matching models.</div>
            )}
          </div>
          <div className="sf-drawer-footer">
            <Link href="/sign-index?tab=streetfurniture" className="sf-drawer-index-link">
              Browse visual index with previews →
            </Link>
          </div>
        </aside>

        {/* Full-bleed 3D Viewport */}
        <section className="sf-viewport-wrap">
          <div ref={canvasContainerRef} className="sf-canvas-container" />

          <div
            className={`sf-hover-tooltip${hoverInfo ? '' : ' sf-hidden'}`}
            style={hoverInfo ? { left: `${hoverInfo.left}px`, top: `${hoverInfo.top}px` } : undefined}
          >
            <div className="sf-ht-label">{hoverInfo?.label || ''}</div>
            <div className="sf-ht-meta">{hoverInfo?.dimsMm || ''}</div>
          </div>

          <div
            className={`sf-element-tooltip${selectedInfo ? '' : ' sf-hidden'}`}
            style={
              selectedInfo
                ? {
                    opacity: selectedPos.visible ? 1 : 0,
                    pointerEvents: selectedPos.visible ? 'auto' : 'none',
                    left: `${selectedPos.x}px`,
                    top: `${selectedPos.y}px`,
                  }
                : undefined
            }
          >
            <div className="sf-et-head">
              <span className="sf-et-badge">{t('Selected Element')}</span>
              <button
                className="sf-et-close"
                type="button"
                onClick={() => sceneMgrRef.current?.clearSelection()}
              >
                ×
              </button>
            </div>
            <div className="sf-et-title">{selectedInfo?.label || ''}</div>
            <div className="sf-et-grid">
              <span className="sf-et-k">{t('Dimensions')}</span>
              <span className="sf-et-v sf-et-mono">{selectedInfo?.dimsMm || ''}</span>
              <span className="sf-et-k">{t('Material')}</span>
              <span className="sf-et-v">{selectedInfo?.materialName || ''}</span>
            </div>
          </div>

          <div
            ref={contextMenuElRef}
            className={`sf-context-menu${contextMenu ? '' : ' sf-hidden'}`}
            style={contextMenu ? { left: `${contextMenu.left}px`, top: `${contextMenu.top}px` } : undefined}
          >
            <div className="sf-cm-header">
              <div className="sf-cm-title">{contextMenu?.label || ''}</div>
              <div className="sf-cm-sub">{contextMenu?.dimsMm || ''}</div>
            </div>
            <button
              className="sf-cm-item"
              type="button"
              onClick={() => {
                if (contextMenu?.mesh) sceneMgrRef.current?.hideMesh(contextMenu.mesh);
                contextOpenRef.current = false;
                setContextMenu(null);
              }}
            >
              Hide This Element
            </button>
            {contextMenu?.sameTypeCount > 1 && (
              <button
                className="sf-cm-item"
                type="button"
                onClick={() => {
                  if (contextMenu?.label) sceneMgrRef.current?.hideMeshesByLabel(contextMenu.label);
                  contextOpenRef.current = false;
                  setContextMenu(null);
                }}
              >
                {`Hide All "${contextMenu.label}" (${contextMenu.sameTypeCount})`}
              </button>
            )}
            <button
              className={`sf-cm-item sf-cm-divider${hiddenCount === 0 ? ' sf-hidden' : ''}`}
              type="button"
              onClick={() => {
                sceneMgrRef.current?.showAllElements();
                contextOpenRef.current = false;
                setContextMenu(null);
              }}
            >
              Show All Hidden
            </button>
          </div>

          {/* Slim Single-Row Floating Viewport Toolbar */}
          <div className="sf-viewport-toolbar">
            <div className="sf-btn-group">
              {['iso', 'front', 'side', 'top'].map((cam) => (
                <button
                  key={cam}
                  className="sf-vp-btn"
                  type="button"
                  onClick={() => sceneMgrRef.current?.setCameraPreset(cam)}
                >
                  {cam.charAt(0).toUpperCase() + cam.slice(1)}
                </button>
              ))}
            </div>

            <div className="sf-btn-group sf-toolbar-tools">
              <button
                className={`sf-vp-btn${footingsVisible ? ' active' : ''}`}
                type="button"
                onClick={() => {
                  const next = !footingsVisible;
                  setFootingsVisible(next);
                  sceneMgrRef.current?.setFootingsVisible(next);
                }}
              >
                Footings
              </button>
              {!activeModel.hasOwnPavement && (
                <button
                  className={`sf-vp-btn${roadsideVisible ? ' active' : ''}`}
                  type="button"
                  onClick={() => {
                    const next = !roadsideVisible;
                    setRoadsideVisible(next);
                    sceneMgrRef.current?.setRoadsideVisible(next);
                  }}
                >
                  Roadside
                </button>
              )}
              <button
                className={`sf-vp-btn${bboxVisible ? ' active' : ''}`}
                type="button"
                onClick={() => {
                  const next = !bboxVisible;
                  setBboxVisible(next);
                  sceneMgrRef.current?.setBoundingBoxVisible(next);
                }}
              >
                BBox
              </button>
              <button
                className={`sf-vp-btn${wireframe ? ' active' : ''}`}
                type="button"
                onClick={() => {
                  const next = !wireframe;
                  setWireframe(next);
                  sceneMgrRef.current?.setWireframe(next);
                }}
              >
                Wire
              </button>
              <button
                className={`sf-vp-btn sf-vp-btn-icon${isMeasuring ? ' active' : ''}`}
                type="button"
                title="Measure Tool (Click points, right-click undo, double-click finish)"
                aria-label="Measure Tool"
                aria-pressed={isMeasuring}
                onClick={() => {
                  const next = !isMeasuring;
                  setIsMeasuring(next);
                  sceneMgrRef.current?.setMeasuring(next);
                }}
              >
                <Ruler size={13} />
                <span>Measure</span>
              </button>
              {(measureState.count > 0 || isMeasuring) && (
                <button
                  className="sf-vp-btn sf-vp-btn-icon"
                  type="button"
                  title="Clear Measurement"
                  aria-label="Clear Measurement"
                  onClick={() => sceneMgrRef.current?.clearMeasure()}
                >
                  <Trash2 size={13} />
                </button>
              )}
              {hiddenCount > 0 && (
                <button
                  className="sf-vp-btn has-hidden"
                  type="button"
                  onClick={() => {
                    sceneMgrRef.current?.showAllElements();
                    contextOpenRef.current = false;
                    setContextMenu(null);
                  }}
                >
                  {`Unhide (${hiddenCount})`}
                </button>
              )}
              <label className="sf-toolbar-slider-wrap" title="Concrete opacity (X-ray)">
                <span>Concrete</span>
                <input
                  className="sf-toolbar-slider"
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={concreteOpacity}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setConcreteOpacity(val);
                    sceneMgrRef.current?.setConcreteOpacity(val);
                  }}
                />
                <span className="sf-toolbar-slider-val">{concreteOpacity}%</span>
              </label>
            </div>
          </div>

          {/* Floating 3D Measure Readout Card (similar to /map MeasureTool, in mm / m² / °) */}
          {(isMeasuring || measureState.count > 0) && (
            <div
              className="sf-measure-card"
              role="status"
              aria-live="polite"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sf-measure-head">
                <span className="sf-measure-title">
                  <Ruler size={13} />
                  <span>{isMeasuring ? 'Measuring' : 'Measurement'}</span>
                </span>
                {measureState.count > 0 && (
                  <button
                    type="button"
                    className="sf-measure-clear"
                    onClick={(e) => {
                      e.stopPropagation();
                      sceneMgrRef.current?.clearMeasure();
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
              {measureState.stats ? (
                <div className="sf-measure-grid">
                  <span className="sf-measure-k">Length</span>
                  <span className="sf-measure-v">
                    {`${Math.round(measureState.stats.lengthMm)} mm`}
                    {measureState.stats.lengthMm >= 1000
                      ? ` (${(measureState.stats.lengthMm / 1000).toFixed(2)} m)`
                      : ''}
                  </span>
                  {measureState.stats.deltasMm && (
                    <>
                      <span className="sf-measure-k">ΔX / ΔY / ΔZ</span>
                      <span className="sf-measure-v">
                        {`${Math.round(measureState.stats.deltasMm.dx)} / ${Math.round(measureState.stats.deltasMm.dy)} / ${Math.round(measureState.stats.deltasMm.dz)} mm`}
                      </span>
                    </>
                  )}
                  {measureState.stats.areaM2 != null && (
                    <>
                      <span className="sf-measure-k">Area</span>
                      <span className="sf-measure-v">
                        {measureState.stats.areaM2 >= 0.01
                          ? `${measureState.stats.areaM2.toFixed(3)} m²`
                          : `${Math.round(measureState.stats.areaM2 * 1e6)} mm²`}
                      </span>
                    </>
                  )}
                  {measureState.stats.angleDeg != null && (
                    <>
                      <span className="sf-measure-k">Angle</span>
                      <span className="sf-measure-v">{`${measureState.stats.angleDeg.toFixed(1)}°`}</span>
                    </>
                  )}
                </div>
              ) : (
                <div className="sf-measure-hint">
                  {measureState.count === 0
                    ? 'Click model to place start point.'
                    : 'Click next point · Right-click undo · Dbl-click finish.'}
                </div>
              )}
              {measureState.stats && isMeasuring && (
                <div className="sf-measure-hint sf-measure-hint--compact">
                  Right-click undo · Dbl-click finish · Esc stop
                </div>
              )}
            </div>
          )}

          {/* Minimal Bottom Status Pill — no duplicated title/code */}
          <div className="sf-viewport-hud">
            <span className="sf-hud-summary">{hudState.summary}</span>
            <div className="sf-hud-right">
              <span className="sf-dim-chip">{hudState.dims}</span>
              <a
                className="sf-pdf-link"
                href={activePdfLink.url}
                target="_blank"
                rel="noopener noreferrer"
                title={`Open ${activePdfLink.label} standard drawing PDF`}
              >
                {activePdfLink.label ? `${activePdfLink.label} PDF ↗` : 'PDF ↗'}
              </a>
            </div>
          </div>
        </section>

        {/* Clean Tabbed Inspector — Progressive Disclosure (Configure vs Specs) */}
        <aside className="sf-sidebar-right" aria-hidden={!rightSidebarOpen}>
          <div className="sf-inspector-tabs-bar">
            <div className="sf-segmented" role="tablist" aria-label="Inspector sections">
              <button
                type="button"
                role="tab"
                aria-selected={inspectorTab === 'controls'}
                className={`sf-seg-btn${inspectorTab === 'controls' ? ' active' : ''}`}
                onClick={() => setInspectorTab('controls')}
              >
                Configure
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inspectorTab === 'specs'}
                className={`sf-seg-btn${inspectorTab === 'specs' ? ' active' : ''}`}
                onClick={() => setInspectorTab('specs')}
              >
                Specs
              </button>
            </div>
            <button
              className="sf-panel-collapse-btn"
              type="button"
              aria-label="Collapse inspector panel"
              onClick={() => setRightSidebarOpen(false)}
            >
              ×
            </button>
          </div>

          <div className="sf-inspector-scroll">
            {inspectorTab === 'controls' ? (
              <div className="sf-controls-pane">
                {visibleParams.length > 0 ? (
                  <div className="sf-param-controls">
                    {visibleParams.map((p) => {
                      const val = activeParams[p.key] ?? p.default;
                      if (p.type === 'range') {
                        return (
                          <div key={p.key} className="sf-param-field">
                            <div className="sf-param-label-row">
                              <label>{p.label}</label>
                              <span className="sf-param-value">{`${val}${p.unit ? ` ${p.unit}` : ''}`}</span>
                            </div>
                            <input
                              type="range"
                              className="sf-param-range"
                              min={p.min}
                              max={p.max}
                              step={p.step}
                              value={val}
                              onChange={(e) => updateParam(p.key, Number(e.target.value))}
                            />
                          </div>
                        );
                      }
                      if (p.type === 'select') {
                        const visibleOptions = p.options.filter(
                          (opt) => !opt.showWhen || opt.showWhen(activeParams)
                        );
                        const effectiveVal = visibleOptions.some(
                          (opt) => String(opt.value) === String(val)
                        )
                          ? val
                          : visibleOptions[0]?.value ?? val;
                        return (
                          <div key={p.key} className="sf-param-field">
                            <label className="sf-param-label">{p.label}</label>
                            <select
                              value={String(effectiveVal)}
                              onChange={(e) => updateParam(p.key, e.target.value)}
                            >
                              {visibleOptions.map((opt) => (
                                <option key={String(opt.value)} value={String(opt.value)}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      }
                      if (p.type === 'toggle') {
                        const checked = Boolean(val);
                        return (
                          <label key={p.key} className="sf-toggle-row">
                            <span className="sf-toggle-label">{p.label}</span>
                            <input
                              type="checkbox"
                              className="sf-switch-input"
                              checked={checked}
                              onChange={(e) => updateParam(p.key, e.target.checked)}
                            />
                            <span className={`sf-switch${checked ? ' on' : ''}`} aria-hidden="true" />
                          </label>
                        );
                      }
                      return (
                        <div key={p.key} className="sf-param-field">
                          <label className="sf-param-label">{p.label}</label>
                          <input
                            type="text"
                            value={String(val)}
                            onChange={(e) => updateParam(p.key, e.target.value)}
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="sf-empty-state">No configurable options for this model.</div>
                )}

                {hasNonDefaultParams && (
                  <button className="sf-reset-btn" type="button" onClick={resetParams}>
                    Reset to defaults
                  </button>
                )}

                <div className="sf-tip-line">
                  Tip: Click any part for dims &amp; material, right-click to hide.
                </div>
              </div>
            ) : (
              <div className="sf-specs-pane">
                {activeModel.category && (
                  <div className="sf-spec-meta-row">
                    <span className="sf-spec-cat-pill">{catLabel(activeModel.category)}</span>
                    <span className="sf-spec-code-muted">{formatDrawingNo(activeModel.drawingNo)}</span>
                  </div>
                )}

                <dl className="sf-spec-list">
                  {activeModel.specs?.steel && (
                    <div className="sf-spec-item">
                      <dt>Steel / Structure</dt>
                      <dd>{activeModel.specs.steel}</dd>
                    </div>
                  )}
                  {activeModel.specs?.concrete && (
                    <div className="sf-spec-item">
                      <dt>Concrete / Footing</dt>
                      <dd>{activeModel.specs.concrete}</dd>
                    </div>
                  )}
                  {activeModel.specs?.finish && (
                    <div className="sf-spec-item">
                      <dt>Finish</dt>
                      <dd>{activeModel.specs.finish}</dd>
                    </div>
                  )}
                  {activeModel.specs?.notes && (
                    <div className="sf-spec-item">
                      <dt>Notes</dt>
                      <dd>{activeModel.specs.notes}</dd>
                    </div>
                  )}
                </dl>

                {activeDrawingLinks.length > 0 && (
                  <div className="sf-spec-refs">
                    <div className="sf-spec-refs-title">HyD Drawings</div>
                    <div className="sf-spec-ref-chips">
                      {activeDrawingLinks.map((lnk) => (
                        <a
                          key={lnk.url}
                          href={lnk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="sf-ref-chip"
                        >
                          {lnk.label} ↗
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </main>

      {exportOpen && (
        <div
          ref={exportMenuRef}
          className="sf-export-menu"
          role="menu"
          style={{ top: `${exportPos.top}px`, right: `${exportPos.right}px` }}
        >
          {['glb', 'gltf', 'obj', 'stl'].map((fmt) => (
            <button
              key={fmt}
              type="button"
              role="menuitem"
              className="sf-export-item"
              onClick={() => {
                sceneMgrRef.current?.exportModel(fmt, `HyD_${activeModel.id}`);
                setExportOpen(false);
              }}
            >
              <span className="sf-export-ext">.{fmt.toUpperCase()}</span>
              <span className="sf-export-hint">
                {fmt === 'glb'
                  ? 'Recommended'
                  : fmt === 'gltf'
                    ? 'JSON scene'
                    : fmt === 'obj'
                      ? 'Mesh'
                      : '3D print'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
