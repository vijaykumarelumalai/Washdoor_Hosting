// src/components/ServiceTypeSelect.tsx
// Clean grouped Service Type selector with Standard Services, Custom Services (Edit/Delete), and "+ Add Custom Service"

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { getServiceTypes, DEFAULT_SERVICE_TYPES, addCustomServiceType } from '../config/businessRules';
import {
  fetchServiceTypes,
  getFallbackServiceTypes,
  createServiceType,
  updateServiceType,
  deleteServiceType,
} from '../services/serviceTypeService';
import '../styles/ServiceTypeSelect.css';

export const ADD_NEW_SERVICE_SENTINEL = '__add_new_service__';

export function useServiceTypes() {
  const [serviceTypes, setServiceTypes] = useState(() => getServiceTypes());

  useEffect(() => {
    const sync = () => setServiceTypes(getServiceTypes());
    window.addEventListener('washdoor_service_types_updated', sync);
    window.addEventListener('washdoor_settings_updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('washdoor_service_types_updated', sync);
      window.removeEventListener('washdoor_settings_updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return serviceTypes;
}

export default function ServiceTypeSelect({
  value,
  onChange,
  label = null,
  labelClassName = '',
  required = false,
  selectId = undefined,
  selectClassName = '',
  selectStyle = undefined,
  title = undefined,
  allowAdd = true,
  onServiceAdded = undefined,
}: any) {
  const [records, setRecords] = useState<any[]>(() => getFallbackServiceTypes());
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; minWidth: number }>({
    top: 0,
    left: 0,
    minWidth: 230,
  });
  const [isAdding, setIsAdding] = useState(false);
  const [newServiceName, setNewServiceName] = useState('');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const loadRecords = useCallback(async () => {
    try {
      const res = await fetchServiceTypes();
      if (Array.isArray(res?.data) && res.data.length > 0) {
        setRecords(res.data);
        return;
      }
    } catch {}
    setRecords(getFallbackServiceTypes());
  }, []);

  useEffect(() => {
    loadRecords();
    const sync = () => loadRecords();
    window.addEventListener('washdoor_service_types_updated', sync);
    window.addEventListener('washdoor_settings_updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('washdoor_service_types_updated', sync);
      window.removeEventListener('washdoor_settings_updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, [loadRecords]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClose = () => {
      setMenuOpen(false);
      setIsAdding(false);
      setEditingKey(null);
    };
    window.addEventListener('click', handleClose);
    window.addEventListener('scroll', handleClose, true);
    window.addEventListener('resize', handleClose);
    return () => {
      window.removeEventListener('click', handleClose);
      window.removeEventListener('scroll', handleClose, true);
      window.removeEventListener('resize', handleClose);
    };
  }, [menuOpen]);

  const defaultLower = new Set(DEFAULT_SERVICE_TYPES.map((s) => s.toLowerCase()));
  const standardServices = records.filter(
    (r) => r.isDefault || defaultLower.has(String(r.name || '').toLowerCase())
  );
  const rawCustomServices = records.filter(
    (r) => !r.isDefault && !defaultLower.has(String(r.name || '').toLowerCase())
  );
  const trimmedVal = String(value || '').trim();
  const hasValInStandard = standardServices.some(
    (s) => String(s.name || '').toLowerCase() === trimmedVal.toLowerCase()
  );
  const hasValInCustom = rawCustomServices.some(
    (s) => String(s.name || '').toLowerCase() === trimmedVal.toLowerCase()
  );
  const customServices =
    trimmedVal &&
    trimmedVal !== ADD_NEW_SERVICE_SENTINEL &&
    !hasValInStandard &&
    !hasValInCustom
      ? [
          ...rawCustomServices,
          {
            id: `local:${trimmedVal.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            name: trimmedVal,
            isDefault: false,
            isCustom: true,
          },
        ]
      : rawCustomServices;

  const matchedValue = React.useMemo(() => {
    const val = String(value || '').trim();
    if (!val) return standardServices[0]?.name || 'Laundry';
    const match = records.find((r) => String(r.name).toLowerCase() === val.toLowerCase());
    return match ? match.name : val;
  }, [records, standardServices, value]);

  const handleToggleMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const estHeight = 290;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < estHeight && rect.top > estHeight
          ? rect.top - estHeight - 4
          : rect.bottom + 4;
      setMenuPos({
        top: Math.max(8, top),
        left: Math.min(rect.left, window.innerWidth - 260),
        minWidth: Math.max(rect.width, 240),
      });
    }
    setMenuOpen(true);
  };

  const handleConfirmAdd = async () => {
    const trimmed = newServiceName.trim();
    if (!trimmed) return;
    let result: any = { data: null };
    try {
      result = await createServiceType({ name: trimmed });
    } catch {}
    const added = result?.data?.name || trimmed;
    try {
      addCustomServiceType(added);
    } catch {}
    const newEntry = result?.data || {
      id: `local:${added.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name: added,
      isDefault: false,
      isCustom: true,
    };
    setRecords((prev) => {
      const exists = prev.some((r) => String(r.name || '').toLowerCase() === added.toLowerCase());
      return exists ? prev : [...prev, newEntry];
    });
    onChange?.(added);
    onServiceAdded?.(added, true);
    setNewServiceName('');
    setIsAdding(false);
    setMenuOpen(false);
  };

  const handleConfirmEdit = async (srvRecord: any) => {
    const trimmed = editingName.trim();
    if (!trimmed) return;
    const oldName = srvRecord.name;
    try {
      await updateServiceType(srvRecord, { name: trimmed });
    } catch {}
    setRecords((prev) =>
      prev.map((r) =>
        String(r.name || '').toLowerCase() === String(oldName || '').toLowerCase()
          ? { ...r, name: trimmed }
          : r
      )
    );
    await loadRecords();
    if (String(matchedValue).toLowerCase() === String(oldName).toLowerCase()) {
      onChange?.(trimmed);
    }
    setEditingKey(null);
    setEditingName('');
  };

  const handleDeleteCustom = async (srvRecord: any, e: React.MouseEvent) => {
    e.stopPropagation();
    const deletedName = srvRecord.name;
    try {
      await deleteServiceType(srvRecord);
    } catch {}
    setRecords((prev) =>
      prev.filter((r) => String(r.name || '').toLowerCase() !== String(deletedName || '').toLowerCase())
    );
    await loadRecords();
    if (String(matchedValue).toLowerCase() === String(deletedName).toLowerCase()) {
      onChange?.(standardServices[0]?.name || 'Laundry');
    }
  };

  return (
    <>
      {label !== null && (
        <div className="wd-service-label-row">
          <label className={labelClassName} htmlFor={selectId}>
            {label}
            {required ? <span className="req"> *</span> : null}
          </label>
        </div>
      )}

      <button
        ref={triggerRef}
        id={selectId}
        type="button"
        className={`wd-svc-trigger ${menuOpen ? 'open' : ''} ${selectClassName}`}
        style={selectStyle}
        title={title || matchedValue}
        onClick={handleToggleMenu}
        aria-expanded={menuOpen}
      >
        <span className="wd-svc-trigger-text">{matchedValue}</span>
        <span className="wd-svc-trigger-caret">▾</span>
      </button>

      {menuOpen &&
        createPortal(
          <div
            className="wd-svc-menu"
            style={{
              position: 'fixed',
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              minWidth: `${menuPos.minWidth}px`,
              zIndex: 9999,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="wd-svc-menu-scroll">
              <div className="wd-svc-group-label">STANDARD SERVICES</div>
              {standardServices.map((srv) => {
                const isSelected =
                  String(matchedValue).toLowerCase() === String(srv.name).toLowerCase();
                return (
                  <button
                    key={srv.id || srv.name}
                    type="button"
                    className={`wd-svc-option ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      onChange?.(srv.name);
                      setMenuOpen(false);
                    }}
                  >
                    <span>{srv.name}</span>
                    {isSelected && <span className="wd-svc-check">✓</span>}
                  </button>
                );
              })}

              {customServices.length > 0 && (
                <>
                  <div className="wd-svc-divider" />
                  <div className="wd-svc-group-label">CUSTOM SERVICES</div>
                  {customServices.map((srv) => {
                    const rowKey = String(srv.id || srv.name);
                    const isSelected =
                      String(matchedValue).toLowerCase() === String(srv.name).toLowerCase();
                    const isEditingThis = editingKey === rowKey;

                    if (isEditingThis) {
                      return (
                        <div key={rowKey} className="wd-svc-inline-edit-row">
                          <input
                            type="text"
                            className="wd-svc-inline-input"
                            value={editingName}
                            autoFocus
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleConfirmEdit(srv);
                              } else if (e.key === 'Escape') {
                                setEditingKey(null);
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="wd-svc-mini-ok"
                            onClick={() => handleConfirmEdit(srv)}
                            title="Save"
                          >
                            ✓
                          </button>
                          <button
                            type="button"
                            className="wd-svc-mini-cancel"
                            onClick={() => setEditingKey(null)}
                            title="Cancel"
                          >
                            ✕
                          </button>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={rowKey}
                        className={`wd-svc-custom-row ${isSelected ? 'selected' : ''}`}
                        onClick={() => {
                          onChange?.(srv.name);
                          setMenuOpen(false);
                        }}
                      >
                        <span className="wd-svc-custom-name">{srv.name}</span>
                        <span className="wd-svc-custom-actions">
                          <button
                            type="button"
                            className="wd-svc-icon-btn"
                            title="Edit custom service"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingKey(rowKey);
                              setEditingName(srv.name);
                            }}
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            className="wd-svc-icon-btn delete"
                            title="Delete custom service"
                            onClick={(e) => handleDeleteCustom(srv, e)}
                          >
                            🗑
                          </button>
                        </span>
                      </div>
                    );
                  })}
                </>
              )}
            </div>

            {allowAdd && (
              <div className="wd-svc-footer">
                {isAdding ? (
                  <div className="wd-svc-inline-edit-row">
                    <input
                      type="text"
                      className="wd-svc-inline-input"
                      placeholder="New custom service..."
                      value={newServiceName}
                      autoFocus
                      onChange={(e) => setNewServiceName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleConfirmAdd();
                        } else if (e.key === 'Escape') {
                          setIsAdding(false);
                          setNewServiceName('');
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="wd-svc-mini-ok"
                      onClick={handleConfirmAdd}
                      title="Add"
                    >
                      ✓
                    </button>
                    <button
                      type="button"
                      className="wd-svc-mini-cancel"
                      onClick={() => {
                        setIsAdding(false);
                        setNewServiceName('');
                      }}
                      title="Cancel"
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="wd-svc-add-custom-btn"
                    onClick={() => setIsAdding(true)}
                  >
                    + Add Custom Service
                  </button>
                )}
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
