'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useI18n } from '../components/I18nProvider';
import { HYD_MODELS } from './models/catalogModels.js';
import { HyDSceneManager } from './viewer/sceneManager.js';
import { CATEGORY_ZH, formatDrawingNo } from './utils.js';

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
  const [concreteOpacity, setConcreteOpacity] = useState(
    () => DEFAULT_CONCRETE_OPACITY_BY_MODEL[initialModelId] ?? 100
  );
  const [hiddenCount, setHiddenCount] = useState(0);
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true);

  const [hudState, setHudState] = useState({ summary: '', dims: '' });
  const [hoverInfo, setHoverInfo] = useState(null);
  const [selectedInfo, setSelectedInfo] = useState(null);
  const [selectedPos, setSelectedPos] = useState({ x: 0, y: 0, visible: false });
  const [contextMenu, setContextMenu] = useState(null);

  const canvasContainerRef = useRef(null);
  const sceneMgrRef = useRef(null);
  const contextMenuElRef = useRef(null);
  const shouldRefitRef = useRef(true);
  const contextOpenRef = useRef(false);

  const activeModel = useMemo(
    () => HYD_MODELS.find((m) => m.id === activeModelId) || HYD_MODELS[0],
    [activeModelId]
  );
  const activeParams = paramsByModel[activeModel.id] || {};
  const catLabel = (cat) => (locale === 'zh' ? CATEGORY_ZH[cat] || cat : cat);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= 900) {
      setLeftSidebarOpen(false);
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
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        mgr.clearSelection();
        contextOpenRef.current = false;
        setContextMenu(null);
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
      dims: `L ${Math.round(d.length)} × W ${Math.round(d.width)} × H ${Math.round(d.height)} mm`,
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

  const modelCategories = useMemo(
    () => [...new Set(filteredModels.map((m) => m.category))],
    [filteredModels]
  );

  function handleSelectModel(modelId) {
    shouldRefitRef.current = true;
    setActiveModelId(modelId);
    const nextOpacity = DEFAULT_CONCRETE_OPACITY_BY_MODEL[modelId] ?? 100;
    setConcreteOpacity(nextOpacity);
    sceneMgrRef.current?.setConcreteOpacity(nextOpacity);
    if (typeof window !== 'undefined' && window.innerWidth <= 900) {
      setLeftSidebarOpen(false);
    }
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

  return (
    <div className="sf-viewer-shell">
      <div className="sf-subbar">
        <div className="sf-subbar-left">
          <Link href="/sign-index?tab=streetfurniture" className="sf-back-link">
            ← {t('Street Furniture')}
          </Link>
          <span className="sf-subbar-title">
            {formatDrawingNo(activeModel.drawingNo)} — {activeModel.title}
          </span>
        </div>

        <div className="sf-export-bar">
          <span className="sf-export-label">{t('Export 3D')}:</span>
          {['glb', 'gltf', 'obj', 'stl'].map((fmt) => (
            <button
              key={fmt}
              className="sf-btn-export"
              type="button"
              onClick={() => sceneMgrRef.current?.exportModel(fmt, `HyD_${activeModel.id}`)}
            >
              .{fmt.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <main
        className={`sf-workspace${leftSidebarOpen ? '' : ' left-collapsed'}${
          rightSidebarOpen ? '' : ' right-collapsed'
        }`}
      >
        {(leftSidebarOpen || rightSidebarOpen) && (
          <div
            className="sf-drawer-backdrop"
            onClick={() => {
              setLeftSidebarOpen(false);
              setRightSidebarOpen(false);
            }}
            aria-hidden="true"
          />
        )}

        <aside className="sf-sidebar-left" aria-hidden={!leftSidebarOpen}>
          <div className="sf-panel-header">
            <h2>{t('Street Furniture')}</h2>
            <div className="sf-panel-header-actions">
              <span className="sf-pill">{filteredModels.length}</span>
              <button
                className="sf-panel-collapse-btn"
                type="button"
                aria-label="Collapse Models Sidebar"
                onClick={() => setLeftSidebarOpen(false)}
              >
                ‹
              </button>
            </div>
          </div>
          <div className="sf-search-wrap">
            <input
              type="search"
              placeholder={t('Search...')}
              value={modelSearch}
              onChange={(e) => setModelSearch(e.target.value)}
            />
          </div>
          <div className="sf-model-list">
            {modelCategories.map((cat) => (
              <div key={cat}>
                <div className="sf-cat-group-label">{catLabel(cat)}</div>
                {filteredModels
                  .filter((item) => item.category === cat)
                  .map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`sf-model-item${m.id === activeModel.id ? ' active' : ''}`}
                      onClick={() => handleSelectModel(m.id)}
                    >
                      <span className="sf-model-code">{formatDrawingNo(m.drawingNo)}</span>
                      <span className="sf-model-title">{m.title}</span>
                    </button>
                  ))}
              </div>
            ))}
          </div>
        </aside>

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

          <div className="sf-viewport-toolbar">
            <div className="sf-toolbar-top-row">
              <div className="sf-btn-group sf-toolbar-left-group">
                <button
                  className={`sf-vp-btn${leftSidebarOpen ? ' active' : ''}`}
                  type="button"
                  onClick={() =>
                    setLeftSidebarOpen((prev) => {
                      const next = !prev;
                      if (next && window.innerWidth <= 900) setRightSidebarOpen(false);
                      return next;
                    })
                  }
                >
                  ☰ Models
                </button>
                <span className="sf-toolbar-divider" aria-hidden="true" />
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
              <div className="sf-btn-group sf-toolbar-specs-group">
                <button
                  className={`sf-vp-btn${rightSidebarOpen ? ' active' : ''}`}
                  type="button"
                  onClick={() =>
                    setRightSidebarOpen((prev) => {
                      const next = !prev;
                      if (next && window.innerWidth <= 900) setLeftSidebarOpen(false);
                      return next;
                    })
                  }
                >
                  ⚙ Specs
                </button>
              </div>
            </div>

            <div className="sf-btn-group sf-toolbar-right-group">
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
                  HK Roadside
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
                Wireframe
              </button>
              <button
                className={`sf-vp-btn${hiddenCount > 0 ? ' has-hidden' : ''}`}
                type="button"
                disabled={hiddenCount === 0}
                onClick={() => {
                  sceneMgrRef.current?.showAllElements();
                  contextOpenRef.current = false;
                  setContextMenu(null);
                }}
              >
                {hiddenCount > 0 ? `Show All (${hiddenCount})` : 'Show All'}
              </button>
              <label className="sf-toolbar-slider-wrap">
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

          <div className="sf-viewport-hud">
            <div className="sf-hud-left">
              <span className="sf-hud-code">{formatDrawingNo(activeModel.drawingNo)}</span>
              <strong className="sf-hud-title">{activeModel.title}</strong>
              <span className="sf-hud-summary">{hudState.summary}</span>
            </div>
            <div className="sf-hud-right">
              <div className="sf-dim-chip">{hudState.dims}</div>
              <a
                className="sf-pdf-link"
                href={activeModel.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                PDF ↗
              </a>
            </div>
          </div>
        </section>

        <aside className="sf-sidebar-right" aria-hidden={!rightSidebarOpen}>
          <div className="sf-panel-header">
            <h2>{t('Parameters & Specs')}</h2>
            <div className="sf-panel-header-actions">
              <button className="sf-btn-text" type="button" onClick={resetParams}>
                {t('Reset')}
              </button>
              <button
                className="sf-panel-collapse-btn"
                type="button"
                aria-label="Collapse Parameters Sidebar"
                onClick={() => setRightSidebarOpen(false)}
              >
                ›
              </button>
            </div>
          </div>
          <div className="sf-inspector-scroll">
            <p className="sf-model-desc">{activeModel.description}</p>
            <div className="sf-param-controls">
              {activeModel.params.map((p) => {
                if (p.showWhen && !p.showWhen(activeParams)) return null;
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
                      <div className="sf-param-label-row">
                        <label>{p.label}</label>
                      </div>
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
                  return (
                    <div key={p.key} className="sf-param-field">
                      <label className="sf-toggle-row">
                        <span>{p.label}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(val)}
                          onChange={(e) => updateParam(p.key, e.target.checked)}
                        />
                      </label>
                    </div>
                  );
                }
                return (
                  <div key={p.key} className="sf-param-field">
                    <div className="sf-param-label-row">
                      <label>{p.label}</label>
                    </div>
                    <input
                      type="text"
                      value={String(val)}
                      onChange={(e) => updateParam(p.key, e.target.value)}
                    />
                  </div>
                );
              })}
            </div>

            <div className="sf-spec-card">
              <h3>HyD Standard Specification</h3>
              <dl className="sf-spec-list">
                <div>
                  <dt>Steel / Structure</dt>
                  <dd>{activeModel.specs.steel}</dd>
                </div>
                <div>
                  <dt>Concrete / Footing</dt>
                  <dd>{activeModel.specs.concrete}</dd>
                </div>
                <div>
                  <dt>Surface Finish</dt>
                  <dd>{activeModel.specs.finish}</dd>
                </div>
                <div>
                  <dt>Design Notes</dt>
                  <dd>{activeModel.specs.notes}</dd>
                </div>
              </dl>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
