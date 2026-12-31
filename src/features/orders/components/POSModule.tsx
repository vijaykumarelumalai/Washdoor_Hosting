// src/components/POSModule.jsx
// Washdoor Orders & POS Counter Intake & Management Module
// Matches the exact Orders & POS design with Orders List Table and Counter Intake Register

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import ClothIllustration from '@/components/ClothIllustration';
import OrderReviewCard from '@/components/OrderReviewCard';
import SideEditPanel from './SideEditPanel';
import { GarmentInspectionSection } from '@/features/garment-inspection';
import ViewOrderModal from '@/components/ViewOrderModal';
import ThermalReceiptModal from '@/features/thermal-receipt';
import ScheduleDeliveryModal from '@/components/ScheduleDeliveryModal';
import DriverAssignModal from '@/components/DriverAssignModal';
import WeightUpdateModal from '@/components/WeightUpdateModal';
import PaymentUpdateModal from '@/components/PaymentUpdateModal';
import GstUpdateModal from '@/components/GstUpdateModal';
import CustomerMessageModal from '@/components/CustomerMessageModal';
import { OrdersNewModule } from '@/features/orders-new';
import ServiceTypeSelect from '@/components/ServiceTypeSelect';
import { StaffSearchDropdown } from '@/features/staff-management/staff';
import { formatServiceBreakdown } from '@/config/businessRules';
import {
  getProducts,
  searchCustomers,
  createOrderWithCustomer,
  getNextOrderId,
  updateOrderInSupabase,
  fetchActiveStaffMaster,
  fetchActivePickupDeliveryMaster,
} from '@/services/customerService';
import {
  normalizeMobileNumber,
  formatPhoneDisplay,
  friendlySupabaseError,
} from '@/utils/validation';
import { useLanguage } from '@/context/LanguageContext';
import { exportToExcel, exportToPdf, exportToCsv } from '@/services/exportService';
import {
  ORDER_COLUMNS,
  DEFAULT_COLUMN_IDS,
  ALL_COLUMN_IDS,
  REQUIRED_COLUMN_IDS,
  enforceRequiredColumns,
} from '@/config/orderColumnsConfig';
import {
  loadColumnPreferences,
  saveColumnPreferences,
} from '@/services/columnPreferenceService';
import {
  isOnCallOrderType,
  splitIsoToLocalDateAndTime,
  formatScheduledDateTime,
  resolveDisplayScheduledDelivery,
  validateOnCallSchedule,
} from '@/utils/onCallScheduling';
import '@/styles/POSModule.css';

const DEFAULT_PRODUCTS = [
  { id: 'shirt', name: 'Shirt', category: 'Men', price: 15, unit: 'piece' },
  { id: 'tshirt', name: 'T-Shirt', category: 'Men', price: 12, unit: 'piece' },
  { id: 'formal_pant', name: 'Formal Pant', category: 'Men', price: 20, unit: 'piece' },
  { id: 'jeans', name: 'Jeans', category: 'Men', price: 25, unit: 'piece' },
  { id: 'saree', name: 'Saree', category: 'Women', price: 60, unit: 'piece' },
  { id: 'chudidar', name: 'Chudidar / Salwar', category: 'Women', price: 35, unit: 'piece' },
  { id: 'kurti', name: 'Kurti', category: 'Women', price: 30, unit: 'piece' },
  { id: 'shorts', name: 'Shorts', category: 'Kids', secondaryCategory: 'Men', price: 15, unit: 'piece' },
  { id: 'bedsheet', name: 'Bedsheet', category: 'Home Linen', price: 50, unit: 'piece' },
  { id: 'pillow_cover', name: 'Pillow Cover', category: 'Home Linen', price: 10, unit: 'piece' },
  { id: 'towel', name: 'Towel', category: 'Home Linen', price: 15, unit: 'piece' },
  { id: 'jacket', name: 'Jacket', category: 'Men', secondaryCategory: 'Women', price: 50, unit: 'piece' },
  { id: 'blazer_suit', name: 'Blazer / Suit', category: 'Men', price: 100, unit: 'piece' },
  { id: 'sweater', name: 'Sweater', category: 'Men', secondaryCategory: 'Women', price: 40, unit: 'piece' },
  { id: 'cap', name: 'Cap', category: 'Accessories', secondaryCategory: 'Kids', price: 10, unit: 'piece' },
  { id: 'curtain', name: 'Curtain', category: 'Home Linen', price: 60, unit: 'piece' },
];

const CATEGORIES = ['All Items', 'Men', 'Women', 'Kids', 'Home Linen', 'Accessories'];

export function normalizeOrderStatus(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s.includes('cancel')) return 'Cancelled';
  if (s.includes('deliver') || s.includes('complete')) return 'Delivered';
  if (s.includes('ready') || s.includes('billing')) return 'Ready';
  if (s.includes('receive') || s.includes('intake') || s.includes('new') || s.includes('overdue')) return 'Order Received';
  if (s.includes('progress') || s.includes('wash') || s.includes('iron') || s.includes('process')) return 'In Progress';
  return 'Order Received';
}

const EDIT_CATALOG_ITEMS = [
  { id: 'shirt', name: 'Shirt', category: 'Men', price: 15, unit: 'piece', icon: '👕' },
  { id: 'tshirt', name: 'T-Shirt', category: 'Men', price: 12, unit: 'piece', icon: '👕' },
  { id: 'formal_pant', name: 'Formal Pant', category: 'Men', price: 20, unit: 'piece', icon: '👖' },
  { id: 'jeans', name: 'Jeans', category: 'Men', price: 25, unit: 'piece', icon: '👖' },
  { id: 'saree', name: 'Saree', category: 'Women', price: 60, unit: 'piece', icon: '🥻' },
  { id: 'towel', name: 'Towel', category: 'Home Linen', price: 15, unit: 'piece', icon: '🧼' },
  { id: 'kurta', name: 'Kurta', category: 'Men', secondaryCategory: 'Women', price: 25, unit: 'piece', icon: '👘' },
  { id: 'frock', name: 'Frock', category: 'Women', secondaryCategory: 'Kids', price: 30, unit: 'piece', icon: '👗' },
  { id: 'shorts', name: 'Shorts', category: 'Kids', secondaryCategory: 'Men', price: 15, unit: 'piece', icon: '🩳' },
  { id: 'bedsheet', name: 'Bedsheet', category: 'Home Linen', price: 40, unit: 'piece', icon: '🛏️' },
  { id: 'shoes', name: 'Shoes', category: 'Accessories', price: 80, unit: 'pair', icon: '👟' },
  { id: 'jacket', name: 'Jacket', category: 'Men', secondaryCategory: 'Women', price: 45, unit: 'piece', icon: '🧥' },
];

export function groupServicesByType(services: Array<Record<string, unknown>> = [], ord: Record<string, unknown> = {}) {
  const groups: Record<string, unknown> = {};
  const orderDefaultService = ord.service_category || ord.service_type || ord.preference || 'Standard Services';

  services.forEach((item) => {
    let group = item.serviceType || item.service || item.category;
    if (!group) {
      const lower = (item.name || '').toLowerCase();
      if (lower.includes('dry clean') || lower.includes('drycleaning')) {
        group = 'Dry Cleaning';
      } else if (lower.includes('steam press') || lower.includes('iron') || lower.includes('press')) {
        group = 'Steam Press & Ironing';
      } else if (lower.includes('wash') || lower.includes('laundry')) {
        group = 'Laundry / Normal Wash';
      } else if (lower.includes('starch') || lower.includes('softener') || lower.includes('finish') || lower.includes('perfume') || lower.includes('addon')) {
        group = 'Finishes & Add-ons';
      } else if (lower.includes('curtain') || lower.includes('bedsheet') || lower.includes('towel') || lower.includes('linen') || lower.includes('blanket')) {
        group = 'Home Linen & Bedding';
      } else if (lower.includes('shoe') || lower.includes('bag') || lower.includes('leather')) {
        group = 'Shoe & Special Care';
      } else {
        group = orderDefaultService || 'Standard Services';
      }
    }
    if (!groups[group]) {
      groups[group] = [];
    }
    groups[group].push(item);
  });

  return groups;
}

export function getServiceItemIcon(item: Record<string, unknown> = {}) {
  if (item.icon) return item.icon;
  const lower = (item.name || '').toLowerCase();
  if (lower.includes('steam press') || lower.includes('iron') || lower.includes('press')) return '♨️';
  if (lower.includes('dry clean') || lower.includes('drycleaning')) return '✨';
  if (lower.includes('wash') || lower.includes('laundry')) return '🧺';
  if (lower.includes('starch') || lower.includes('finish')) return '👔';
  if (lower.includes('softener') || lower.includes('fragrance') || lower.includes('perfume')) return '🌸';
  if (lower.includes('saree')) return '🥻';
  if (lower.includes('curtain')) return '🪟';
  if (lower.includes('bed') || lower.includes('pillow')) return '🛏️';
  if (lower.includes('shoe')) return '👟';
  if (lower.includes('towel')) return '🧼';
  if (lower.includes('pant') || lower.includes('jeans')) return '👖';
  return '👕';
}

function ServicesPopoverPortal({ popoverData, onClose, popoverRef }) {
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'hidden'
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [positionStyle, setPositionStyle] = useState({});

  const {
    orderNum = '',
    anchorRect = null,
    services = [],
    totalPieces = 0,
    orderServiceCategory,
  } = popoverData || {};

  useEffect(() => {
    setCollapsedGroups({});
  }, [orderNum, popoverData]);

  const toggleGroup = (groupTitle: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupTitle]: !prev[groupTitle],
    }));
  };

  const hiddenServices = services.slice(1);
  const displayedServices = activeTab === 'all' ? services : (hiddenServices.length > 0 ? hiddenServices : services);
  const grouped = groupServicesByType(displayedServices, { service_category: orderServiceCategory });

  const [bodyMaxHeight, setBodyMaxHeight] = useState<number>(260);

  useEffect(() => {
    if (!popoverData || typeof document === 'undefined' || !anchorRect) return;
    const isMobile = window.innerWidth <= 640;
    if (isMobile) {
      setPositionStyle({});
      setBodyMaxHeight(Math.round(window.innerHeight * 0.52));
      return;
    }

    const { top, bottom, left, right } = anchorRect;
    const popoverWidth = 330;
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;

    const spaceBelow = viewportHeight - bottom - 12;
    const spaceAbove = top - 12;
    const openBelow = spaceBelow >= 220 || spaceBelow >= spaceAbove;

    const availableHeight = openBelow ? (viewportHeight - (bottom + 6) - 12) : (top - 18);
    const chromeHeight = 135; // header + tabs + footer
    const nextBodyMax = Math.max(120, Math.min(340, availableHeight - chromeHeight));
    setBodyMaxHeight(nextBodyMax);

    let calculatedLeft = left;
    if (calculatedLeft + popoverWidth > viewportWidth - 16) {
      calculatedLeft = (right || left) - popoverWidth;
    }
    if (calculatedLeft < 16) calculatedLeft = 16;
    if (calculatedLeft + popoverWidth > viewportWidth - 16) {
      calculatedLeft = viewportWidth - popoverWidth - 16;
    }

    setPositionStyle({
      ...(openBelow
        ? { top: `${Math.round(bottom + 6)}px` }
        : { bottom: `${Math.round(viewportHeight - top + 6)}px` }),
      left: `${Math.round(calculatedLeft)}px`,
      width: `${popoverWidth}px`,
      maxHeight: `${Math.round(Math.max(180, availableHeight))}px`,
      display: 'flex',
      flexDirection: 'column',
    });
  }, [popoverData, anchorRect, activeTab, displayedServices.length, popoverRef]);

  if (!popoverData || typeof document === 'undefined') return null;

  const displayedPieceCount = displayedServices.reduce(
    (acc, it) => acc + (Number(it.count || it.qty || it.quantity) || 1),
    0
  );

  return createPortal(
    <>
      {/* Backdrop for mobile bottom sheet */}
      <div
        className="pos-services-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Popover / Bottom Sheet Container */}
      <div
        ref={popoverRef}
        className="pos-services-popover-container"
        style={positionStyle}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`Services breakdown for Order ${orderNum}`}
      >
        {/* Mobile Drag Handle */}
        <div className="pos-services-popover-drag-handle" />

        {/* Header */}
        <div className="pos-services-popover-header">
          <div className="pos-services-popover-title-wrap">
            <div className="pos-services-popover-title">
              <span>Services & Garments</span>
            </div>
            <div className="pos-services-popover-order-badge">
              Order #{orderNum}
            </div>
          </div>
          <div className="pos-services-popover-header-actions">
            <span className="pos-services-popover-pcs-badge" title="Total Pieces in Order">
              🏷️ {totalPieces} pcs
            </span>
            <button
              type="button"
              className="pos-services-popover-close-btn"
              onClick={onClose}
              title="Close (Esc)"
              aria-label="Close popover"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Tab switcher: Hidden vs All */}
        {services.length > 1 && (
          <div className="pos-services-popover-tabs">
            <button
              type="button"
              className={`pos-services-tab-btn ${activeTab === 'hidden' ? 'active' : ''}`}
              onClick={() => setActiveTab('hidden')}
            >
              <span>Hidden Services (+{hiddenServices.length})</span>
            </button>
            <button
              type="button"
              className={`pos-services-tab-btn ${activeTab === 'all' ? 'active' : ''}`}
              onClick={() => setActiveTab('all')}
            >
              <span>All Services ({services.length})</span>
            </button>
          </div>
        )}

        {/* Grouped Services Body (Expand/Collapse Accordions with Exact Garment Icons + Scrollbar) */}
        <div
          className="pos-services-popover-body"
          style={{
            padding: '10px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            flex: '1 1 auto',
            minHeight: 0,
            maxHeight: `${bodyMaxHeight}px`,
            overflowY: 'auto',
            scrollbarWidth: 'thin',
            scrollbarColor: '#94a3b8 #f1f5f9',
          }}
        >
          {Object.keys(grouped).length === 0 ? (
            <div style={{ padding: '16px', textAlign: 'center', color: '#64748b', fontSize: '12px' }}>
              No services to display
            </div>
          ) : (
            Object.entries(grouped).map(([groupTitle, itemsList]) => {
              const typedList = Array.isArray(itemsList) ? itemsList : [];
              const groupPieces = typedList.reduce(
                (acc, it) => acc + (Number(it.count || it.qty || it.quantity) || 1),
                0
              );
              const isCollapsed = Boolean(collapsedGroups[groupTitle]);
              const serviceIcon = getServiceItemIcon({ name: groupTitle });
              return (
                <div
                  key={groupTitle}
                  className="pos-services-group"
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    overflow: 'hidden',
                    background: '#ffffff',
                    marginBottom: 0,
                    flexShrink: 0,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggleGroup(groupTitle)}
                    aria-expanded={!isCollapsed}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      padding: '8px 10px',
                      background: '#f8fafc',
                      border: 'none',
                      borderBottom: isCollapsed ? 'none' : '1px solid #e2e8f0',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                      <span style={{ fontSize: '11px', color: '#2563eb', fontWeight: 800, width: '12px', textAlign: 'center' }}>
                        {isCollapsed ? '▸' : '▾'}
                      </span>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '2px 8px',
                          borderRadius: '999px',
                          background: '#eff6ff',
                          border: '1px solid #bfdbfe',
                          color: '#1d4ed8',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <span>{serviceIcon}</span>
                        <span>{groupTitle}</span>
                      </span>
                    </span>
                    <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', whiteSpace: 'nowrap', flexShrink: 0 }}>
                      {groupPieces} {groupPieces === 1 ? 'garment' : 'garments'}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="pos-services-items-list" style={{ padding: '6px 8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {typedList.map((item, idx) => (
                        <div
                          key={`${item.name}-${idx}`}
                          className="pos-services-item-row"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            padding: '5px 8px',
                            borderRadius: '8px',
                            background: '#f8fafc',
                            border: '1px solid #f1f5f9',
                          }}
                        >
                          <div className="pos-services-item-left" style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                            <span
                              style={{
                                width: '26px',
                                height: '26px',
                                borderRadius: '6px',
                                background: '#ffffff',
                                border: '1px solid #e2e8f0',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              <ClothIllustration itemName={item.name} size={20} />
                            </span>
                            <span
                              className="pos-services-item-name"
                              title={item.name}
                              style={{ fontSize: '12px', fontWeight: 600, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                            >
                              {item.name}
                            </span>
                          </div>
                          <span
                            className="pos-services-item-badge"
                            style={{
                              fontSize: '11px',
                              fontWeight: 700,
                              color: '#1d4ed8',
                              background: '#dbeafe',
                              padding: '2px 7px',
                              borderRadius: '999px',
                              flexShrink: 0,
                            }}
                          >
                            ×{item.count || item.qty || 1}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="pos-services-popover-footer">
          <span>{displayedServices.length} {displayedServices.length === 1 ? 'service' : 'services'} ({displayedPieceCount} pcs)</span>
          <span className="pos-services-popover-footer-total">
            Total Order: {totalPieces} pieces
          </span>
        </div>
      </div>
    </>,
    document.body
  );
}

function formatStatusTimestamp(value) {
  if (!value) return { dateStr: '—', timeStr: '', dateTimeStr: '—' };
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return { dateStr: String(value), timeStr: '', dateTimeStr: String(value) };
  }
  const dateStr = parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timeStr = parsed.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).toUpperCase();
  return {
    dateStr,
    timeStr,
    dateTimeStr: `${dateStr}, ${timeStr}`,
  };
}

function buildOrderActivityTimeline(ord, currencySymbol = '₹') {
  if (!ord) return [];
  const rawStored = Array.isArray(ord.activity_history) && ord.activity_history.length > 0
    ? ord.activity_history
    : (Array.isArray(ord.audit_logs) && ord.audit_logs.length > 0 ? ord.audit_logs : (Array.isArray(ord.logs) ? ord.logs : []));

  const normalizedStored = rawStored.map((ev, idx) => ({
    id: ev.id || `act_${idx}`,
    type: ev.type || (String(ev.title || '').toLowerCase().includes('deliver') ? 'collection' : String(ev.title || '').toLowerCase().includes('pay') ? 'payment' : String(ev.title || '').toLowerCase().includes('service') ? 'service' : String(ev.title || '').toLowerCase().includes('receiv') && !String(ev.title || '').toLowerCase().includes('payment') ? 'received' : 'status'),
    title: ev.title || 'Order Update',
    detail: ev.detail || ev.remarks || '',
    staff: ev.staff || ev.author || ord.attend_staff_name || ord.assigned_staff || 'Counter Staff',
    timestamp: ev.timestamp || ev.time || ord.updated_at || ord.created_at,
  }));

  const staffName = ord.attend_staff_name || ord.status_updated_by || ord.assigned_staff || 'Counter Staff';
  const workStatus = normalizeOrderStatus(ord.order_status || ord.status || 'Order Received');
  const totalAmount = Number(ord.total_amount || ord.grand_total || 0);
  const advancePaid = Number(ord.advance_paid || 0);
  const payStatus = String(ord.payment_status || '');
  const payMode = ord.payment_method || ord.payment?.mode || 'Cash';
  const items = Array.isArray(ord.items) ? ord.items : [];
  const servicesList = Array.isArray(ord.services_allocated) ? ord.services_allocated : [];
  const hasType = (tp) => normalizedStored.some((e) => e.type === tp);

  const synthesized = [...normalizedStored];

  if (workStatus === 'Delivered' && !hasType('collection')) {
    synthesized.push({
      id: 'act_synth_delivered',
      type: 'collection',
      title: 'Order Delivered',
      detail: `Garments delivered to ${ord.collected_by_person || ord.customer_name || 'customer'}`,
      staff: ord.assigned_pickup_delivery_person || staffName,
      timestamp: ord.collection_at || ord.delivered_at || ord.status_updated_at || ord.updated_at || ord.created_at,
    });
  }

  if ((advancePaid > 0 || payStatus.toLowerCase() === 'paid') && !hasType('payment')) {
    const paidAmt = advancePaid > 0 ? advancePaid : totalAmount;
    synthesized.push({
      id: 'act_synth_payment',
      type: 'payment',
      title: 'Payment Received',
      detail: `${currencySymbol}${paidAmt.toFixed(2)} received via ${payMode}`,
      staff: ord.payment_received_by || staffName,
      timestamp: ord.payment_received_at || ord.updated_at || ord.created_at,
    });
  }

  if ((items.length > 0 || servicesList.length > 0) && !hasType('service')) {
    const activeList = items.length > 0 ? items : servicesList;
    const breakdownText = formatServiceBreakdown(activeList, ord.service_category || ord.service_type || 'Laundry', true);
    synthesized.push({
      id: 'act_synth_service',
      type: 'service',
      title: 'Service Allocated',
      detail: breakdownText || `${ord.service_category || 'Laundry'} (${activeList.length} item${activeList.length === 1 ? '' : 's'})`,
      staff: staffName,
      timestamp: ord.updated_at || ord.created_at,
    });
  }

  if (workStatus !== 'Order Received' && workStatus !== 'Delivered' && !hasType('status')) {
    synthesized.push({
      id: 'act_synth_status',
      type: 'status',
      title: 'Status Updated',
      detail: workStatus,
      staff: staffName,
      timestamp: ord.status_updated_at || ord.updated_at || ord.created_at,
    });
  }

  if (!hasType('received')) {
    synthesized.push({
      id: 'act_synth_received',
      type: 'received',
      title: 'Order Received',
      detail: 'New order placed',
      staff: ord.attend_staff_name || ord.assigned_staff || 'Counter Staff',
      timestamp: ord.intake_date || ord.created_at,
    });
  }

  const sorted = synthesized.sort((a, b) => {
    const ta = new Date(a.timestamp).getTime() || 0;
    const tb = new Date(b.timestamp).getTime() || 0;
    return tb - ta;
  });

  // Upgrade the latest stored service event if it was saved in legacy flat format (missing per-service "total = X pcs")
  const activeList = items.length > 0 ? items : servicesList;
  if (activeList.length > 0) {
    const latestServiceIdx = sorted.findIndex((ev) => ev.type === 'service');
    if (latestServiceIdx >= 0 && !String(sorted[latestServiceIdx].detail || '').includes('total =')) {
      const upgradedDetail = formatServiceBreakdown(activeList, ord.service_category || ord.service_type || 'Laundry', true);
      if (upgradedDetail) {
        sorted[latestServiceIdx] = {
          ...sorted[latestServiceIdx],
          detail: upgradedDetail,
        };
      }
    }
  }

  return sorted;
}

function OrderStatusSidePanel({
  order,
  isOpen,
  activeTab,
  onTabChange,
  onClose,
  currencySymbol = '₹',
}) {
  if (!isOpen || !order || typeof document === 'undefined') return null;

  const orderNum = order.order_number || order.order_id || order.work_number || (order.id ? String(order.id) : '—');
  const custName = order.customer_name || order.customer?.customer_name || 'Walk-in Customer';
  const phone = order.formatted_mobile || formatPhoneDisplay(order.mobile_number || order.customer?.mobile_number) || '—';
  const address = order.address || order.delivery_address || order.customer?.address || 'Counter Walk-In';
  const workStatus = normalizeOrderStatus(order.order_status || order.status || 'Order Received');
  const rawOrderType = String(order.order_type || order.intake_method || 'Walk-In').trim();
  const rawOrderTypeLower = rawOrderType.toLowerCase();
  const isOnCallOrder = rawOrderTypeLower.includes('call') || rawOrderTypeLower.includes('phone');
  const isPickupDeliveryOrder = !isOnCallOrder && (rawOrderTypeLower.includes('pickup') || rawOrderTypeLower.includes('delivery'));
  const orderTypeLabel = isOnCallOrder
    ? 'On-Call (Pickup)'
    : isPickupDeliveryOrder
    ? 'Pickup & Delivery'
    : 'Walk-In (Store Drop)';
  const attendStaff = order.attend_staff_name || order.status_updated_by || order.assigned_staff || 'Counter Staff';
  const pickupPerson = order.assigned_pickup_delivery_person || order.assigned_driver || 'Not assigned';
  const statusUpdatedMeta = formatStatusTimestamp(order.status_updated_at || order.updated_at || order.created_at);
  const orderCreatedMeta = formatStatusTimestamp(order.intake_date || order.created_at);

  const items = Array.isArray(order.items) && order.items.length > 0
    ? order.items
    : (Array.isArray(order.services_allocated) ? order.services_allocated.map((s) => ({ name: s.name, qty: s.count || 1, serviceType: order.service_category || 'Laundry', icon: s.icon })) : []);
  const garmentInspections = order.garment_inspections || order.inspections || {};
  const inspectionList = Object.values(garmentInspections).filter(Boolean);

  const totalAmount = Number(order.total_amount || order.grand_total || order.bill_amount || 0);
  const advancePaid = Number(order.advance_paid || order.payment?.advancePaid || 0);
  const balanceDue = Number(order.balance_due !== undefined ? order.balance_due : Math.max(0, totalAmount - advancePaid));
  const payStatus = order.payment_status || order.payment?.status || (totalAmount > 0 && balanceDue <= 0 ? 'Paid' : advancePaid > 0 ? 'Partially Paid' : 'Unpaid');
  const payMode = order.payment_method || order.payment?.mode || 'Cash';
  const paymentMeta = formatStatusTimestamp(order.payment_received_at || (advancePaid > 0 || payStatus === 'Paid' ? (order.updated_at || order.created_at) : null));
  const paymentStaff = order.payment_received_by || attendStaff;

  const isDelivered = workStatus === 'Delivered';
  const collectionMeta = formatStatusTimestamp(order.collection_at || order.delivered_at || (isDelivered ? (order.updated_at || order.created_at) : null));
  const collectedBy = order.collected_by_person || (isDelivered ? (pickupPerson !== 'Not assigned' ? pickupPerson : custName) : 'Pending Collection');
  const attendAndCollectedStaff = (() => {
    const a = String(attendStaff || '').trim();
    const c = String(collectedBy || '').trim();
    if (!c || c === 'Pending Collection' || c.toLowerCase() === a.toLowerCase()) {
      return a || c || 'Counter Staff';
    }
    if (!a) return c;
    return `${a} • ${c}`;
  })();

  const timeline = buildOrderActivityTimeline(order, currencySymbol);

  const statusTone =
    workStatus === 'In Progress' ? { bg: '#fef3c7', color: '#b45309', dot: '#f59e0b', border: '#fde68a' } :
    workStatus === 'Ready' ? { bg: '#dcfce7', color: '#15803d', dot: '#10b981', border: '#bbf7d0' } :
    workStatus === 'Delivered' ? { bg: '#dcfce7', color: '#15803d', dot: '#16a34a', border: '#bbf7d0' } :
    workStatus === 'Cancelled' ? { bg: '#fee2e2', color: '#b91c1c', dot: '#ef4444', border: '#fecaca' } :
    { bg: '#eff6ff', color: '#1d4ed8', dot: '#2563eb', border: '#bfdbfe' };

  const primaryServiceSummary = order.service_category || order.service_type || (items[0]?.serviceType || items[0]?.service || items[0]?.name) || 'Laundry';

  return createPortal(
    <div className="pos-status-drawer-backdrop" onClick={onClose}>
      <aside
        className="pos-status-drawer-panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Order ${orderNum} status and activity panel`}
      >
        {/* Header */}
        <div className="pos-status-drawer-header">
          <div className="pos-status-drawer-title-group">
            <div className="pos-status-drawer-check-badge" style={{ background: statusTone.dot }}>
              {workStatus === 'Cancelled' ? '✕' : workStatus === 'In Progress' ? '⏱' : '✓'}
            </div>
            <div>
              <div className="pos-status-drawer-title-row">
                <h2 className="pos-status-drawer-title">Order {orderNum}</h2>
                <span
                  className="pos-status-drawer-pill"
                  style={{ background: statusTone.bg, color: statusTone.color, borderColor: statusTone.border }}
                >
                  <span className="pos-status-dot" style={{ background: statusTone.dot }} />
                  {workStatus}
                </span>
              </div>
              <div className="pos-status-drawer-sub">
                Updated {statusUpdatedMeta.dateTimeStr} • By {attendStaff}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="pos-status-drawer-close"
            onClick={onClose}
            aria-label="Close panel"
          >
            ✕
          </button>
        </div>

        {/* 4 Tabs matching reference image */}
        <div className="pos-status-drawer-tabs" role="tablist">
          {[
            { id: 'details', label: 'Order Details' },
            { id: 'history', label: 'Activity History' },
            { id: 'payment', label: 'Payment Info' },
            { id: 'collection', label: 'Collection Info' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`pos-status-drawer-tab ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => onTabChange(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="pos-status-drawer-body">
          {/* TAB 1: ORDER DETAILS (Step 2) */}
          {activeTab === 'details' && (
            <div className="pos-status-tab-pane">
              <div className="pos-status-card">
                <h3 className="pos-status-card-title">Order Summary</h3>
                <div className="pos-status-kv-list">
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Order ID</span>
                    <strong className="pos-status-kv-val">{orderNum}</strong>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Order Type</span>
                    <span
                      className="pos-status-drawer-pill"
                      style={
                        isOnCallOrder
                          ? { background: '#fef3c7', color: '#b45309', borderColor: '#fde68a' }
                          : isPickupDeliveryOrder
                          ? { background: '#dcfce7', color: '#15803d', borderColor: '#bbf7d0' }
                          : { background: '#eff6ff', color: '#1d4ed8', borderColor: '#bfdbfe' }
                      }
                    >
                      {isOnCallOrder ? '📞 ' : isPickupDeliveryOrder ? '🚚 ' : '🚶 '}
                      {orderTypeLabel}
                    </span>
                  </div>
                  {!isOnCallOrder && (
                    <div className="pos-status-kv-row">
                      <span className="pos-status-kv-label">Scheduled Delivery</span>
                      <span className="pos-status-kv-val">
                        {formatScheduledDateTime(resolveDisplayScheduledDelivery(order), 'Not Scheduled')}
                      </span>
                    </div>
                  )}
                  {isOnCallOrder && (
                    <>
                      <div className="pos-status-kv-row">
                        <span className="pos-status-kv-label">Scheduled Pickup</span>
                        <span className="pos-status-kv-val">
                          {formatScheduledDateTime(order.scheduled_pickup_at, 'Not Scheduled')}
                        </span>
                      </div>
                      <div className="pos-status-kv-row">
                        <span className="pos-status-kv-label">Scheduled Delivery</span>
                        <span className="pos-status-kv-val">
                          {formatScheduledDateTime(resolveDisplayScheduledDelivery(order), 'Not Scheduled')}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Customer</span>
                    <span className="pos-status-kv-val">{custName}</span>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Mobile</span>
                    <span className="pos-status-kv-val">{phone}</span>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Address</span>
                    <span className="pos-status-kv-val">{address}</span>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Order Date</span>
                    <span className="pos-status-kv-val">{orderCreatedMeta.dateTimeStr}</span>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Current Status</span>
                    <span
                      className="pos-status-drawer-pill"
                      style={{ background: statusTone.bg, color: statusTone.color, borderColor: statusTone.border }}
                    >
                      <span className="pos-status-dot" style={{ background: statusTone.dot }} />
                      {workStatus}
                    </span>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Attend Staff</span>
                    <span className="pos-status-kv-val">{attendStaff}</span>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Assigned Pickup &amp; Delivery</span>
                    <span className="pos-status-kv-val">{pickupPerson}</span>
                  </div>
                </div>
              </div>

              <div className="pos-status-card">
                <h3 className="pos-status-card-title">Services &amp; Garment Details</h3>
                {items.length === 0 ? (
                  <div className="pos-status-empty-note">
                    Primary Service: <strong>{primaryServiceSummary}</strong>
                  </div>
                ) : (
                  <div
                    className="pos-status-garment-list"
                    style={{
                      maxHeight: '260px',
                      overflowY: 'auto',
                      paddingRight: '6px',
                    }}
                  >
                    {items.map((it, idx) => {
                      const qty = Number(it.qty || it.quantity || it.count || 1);
                      const rate = Number(it.rate || it.unit_price || it.price || 0);
                      const svcLabel = it.serviceType || it.service || primaryServiceSummary;
                      return (
                        <div key={`${it.name || 'item'}-${idx}`} className="pos-status-garment-row">
                          <div className="pos-status-garment-left">
                            <span className="pos-status-garment-icon">{getServiceItemIcon(it)}</span>
                            <div>
                              <div className="pos-status-garment-name">{it.name || it.item_name || 'Garment'}</div>
                              <div className="pos-status-garment-svc">{svcLabel}</div>
                            </div>
                          </div>
                          <div className="pos-status-garment-right">
                            <span className="pos-status-garment-qty">×{qty}</span>
                            {rate > 0 && (
                              <span className="pos-status-garment-amt">{currencySymbol}{(rate * qty).toFixed(2)}</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {inspectionList.length > 0 && (
                  <div className="pos-status-inspection-box">
                    <div className="pos-status-inspection-head">Garment Inspection Notes</div>
                    {inspectionList.map((insp, i) => (
                      <div key={insp.id || i} className="pos-status-inspection-item">
                        <strong>{insp.name || insp.garment || 'Garment'}:</strong>{' '}
                        {[insp.color, insp.fabric, insp.brand, insp.stains, insp.notes].filter(Boolean).join(' • ') || 'Inspected'}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ACTIVITY HISTORY (Step 3) */}
          {activeTab === 'history' && (
            <div className="pos-status-tab-pane">
              <div className="pos-status-card">
                <div className="pos-status-timeline">
                  {timeline.map((ev, idx) => {
                    const evMeta = formatStatusTimestamp(ev.timestamp);
                    const dotColor =
                      ev.type === 'collection' ? '#16a34a' :
                      ev.type === 'payment' ? '#2563eb' :
                      ev.type === 'service' ? '#f59e0b' :
                      ev.type === 'status' ? '#0284c7' : '#2563eb';
                    const iconEmoji =
                      ev.type === 'collection' ? '🚚' :
                      ev.type === 'payment' ? '💳' :
                      ev.type === 'service' ? '🔄' :
                      ev.type === 'status' ? '▶' : '✓';

                    return (
                      <div key={ev.id || idx} className="pos-status-timeline-item">
                        <div className="pos-status-timeline-rail">
                          <span className="pos-status-timeline-dot" style={{ background: dotColor }} />
                          {idx < timeline.length - 1 && <span className="pos-status-timeline-line" />}
                        </div>
                        <div className="pos-status-timeline-content">
                          <div className="pos-status-timeline-left">
                            <span className="pos-status-timeline-icon" style={{ color: dotColor }}>{iconEmoji}</span>
                            <div>
                              <div className="pos-status-timeline-title">{ev.title}</div>
                              {ev.detail && <div className="pos-status-timeline-detail">{ev.detail}</div>}
                            </div>
                          </div>
                          <div className="pos-status-timeline-meta">
                            <div className="pos-status-timeline-time">{evMeta.dateTimeStr}</div>
                            <div className="pos-status-timeline-staff">By {ev.staff || attendStaff}</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Bottom Summary Cards */}
              <div className="pos-status-summary-footer-grid">
                <div className="pos-status-mini-card">
                  <span className="pos-status-mini-icon">₹</span>
                  <div>
                    <div className="pos-status-mini-label">Payment Status</div>
                    <div className="pos-status-mini-val" style={{ color: balanceDue <= 0 && totalAmount > 0 ? '#15803d' : '#b45309' }}>
                      {payStatus} {currencySymbol}{totalAmount.toFixed(2)}
                    </div>
                  </div>
                </div>
                <div className="pos-status-mini-card">
                  <span className="pos-status-mini-icon">👤</span>
                  <div>
                    <div className="pos-status-mini-label">Collected By</div>
                    <div className="pos-status-mini-val">{collectedBy}</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PAYMENT INFO (Step 4) */}
          {activeTab === 'payment' && (
            <div className="pos-status-tab-pane">
              <div className="pos-status-card">
                <h3 className="pos-status-card-title">Payment Details</h3>
                <div className="pos-status-kv-list">
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Total Order Amount</span>
                    <strong className="pos-status-kv-val">{currencySymbol}{totalAmount.toFixed(2)}</strong>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Payment Amount Received</span>
                    <strong className="pos-status-kv-val" style={{ color: '#15803d' }}>
                      {currencySymbol}{(advancePaid > 0 ? advancePaid : (payStatus === 'Paid' ? totalAmount : 0)).toFixed(2)}
                    </strong>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Balance Due</span>
                    <strong className="pos-status-kv-val" style={{ color: balanceDue > 0 ? '#dc2626' : '#15803d' }}>
                      {currencySymbol}{balanceDue.toFixed(2)}
                    </strong>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Payment Status</span>
                    <span className="pos-status-kv-val">{payStatus}</span>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Payment Method</span>
                    <span className="pos-status-kv-val">{payMode}</span>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Received Date</span>
                    <span className="pos-status-kv-val">{paymentMeta.dateStr}</span>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Received Time</span>
                    <span className="pos-status-kv-val">{paymentMeta.timeStr || 'Pending'}</span>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Responsible Staff Name</span>
                    <strong className="pos-status-kv-val">{paymentStaff}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: COLLECTION INFO (Step 5) */}
          {activeTab === 'collection' && (
            <div className="pos-status-tab-pane">
              <div className="pos-status-card">
                <h3 className="pos-status-card-title">Garment Collection &amp; Delivery Details</h3>
                <div className="pos-status-kv-list">
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Collection Status</span>
                    <span
                      className="pos-status-drawer-pill"
                      style={{
                        background: isDelivered ? '#dcfce7' : '#fef3c7',
                        color: isDelivered ? '#15803d' : '#b45309',
                        borderColor: isDelivered ? '#bbf7d0' : '#fde68a',
                      }}
                    >
                      {isDelivered ? 'Collected / Delivered' : 'Pending Collection'}
                    </span>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Garment Collection Date</span>
                    <span className="pos-status-kv-val">{isDelivered ? collectionMeta.dateStr : 'Pending'}</span>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Garment Collection Time</span>
                    <span className="pos-status-kv-val">{isDelivered ? (collectionMeta.timeStr || '—') : 'Pending'}</span>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Assigned Pickup &amp; Delivery Person</span>
                    <span className="pos-status-kv-val">{pickupPerson}</span>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Attend Staff / Collected-By Person</span>
                    <strong className="pos-status-kv-val">{attendAndCollectedStaff}</strong>
                  </div>
                  <div className="pos-status-kv-row">
                    <span className="pos-status-kv-label">Delivery / Collection Address</span>
                    <span className="pos-status-kv-val">{address}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>,
    document.body
  );
}

export default function POSModule({
  orders = [],
  loadingOrders = false,
  onRefreshOrders,
  onCreateOrder,
  currencySymbol = '₹',
  showToast,
  onOpenOrderStatus,
  onEditOrder,
  onOrderCreated,
  onNavigateTab: _onNavigateTab,
  onUpdateOrder,
  searchQuery = '',
  onSearchChange,
}) {
  const { t } = useLanguage();

  // Top Header, Search Toolbar & Status Tab State (matching reference mockup)
  const [topSearchQuery, setTopSearchQuery] = useState(searchQuery || '');

  // Synchronize with centralized search bar
  useEffect(() => {
    if (searchQuery !== undefined) {
      setTopSearchQuery(searchQuery);
    }
  }, [searchQuery]);
  const [activeStatusTab, setActiveStatusTab] = useState('All');
  const [activeTopDropdown, setActiveTopDropdown] = useState(null); // 'filters' | 'date' | null
  const [serviceFilter, setServiceFilter] = useState('All Services');
  const [dateFilter, setDateFilter] = useState('All Time');
  const [posViewMode, setPosViewMode] = useState('orders'); // 'orders' | 'intake'
  const [orderDisplayLayout, _setOrderDisplayLayout] = useState('table'); // 'table' | 'cards'
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [activeServicesPopover, setActiveServicesPopover] = useState(null);
  const servicesPopoverRef = useRef(null);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const tableScrollRef = useRef(null);
  const [tableViewportWidth, setTableViewportWidth] = useState(0);

  // Track the exact visible client width of the table card so sticky edit container matches it perfectly without horizontal scroll
  useEffect(() => {
    const updateWidth = () => {
      if (tableScrollRef.current) {
        setTableViewportWidth(tableScrollRef.current.clientWidth);
      }
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateWidth) : null;
    if (ro && tableScrollRef.current) {
      ro.observe(tableScrollRef.current);
    }
    return () => {
      window.removeEventListener('resize', updateWidth);
      ro?.disconnect();
    };
  }, []);

  // Close services popover on outside click, Escape key, window resize or external scroll
  useEffect(() => {
    if (!activeServicesPopover) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setActiveServicesPopover(null);
      }
    };

    const handlePointerDown = (e) => {
      if (
        servicesPopoverRef.current &&
        !servicesPopoverRef.current.contains(e.target) &&
        !e.target.closest('.pos-services-more-btn')
      ) {
        setActiveServicesPopover(null);
      }
    };

    const handleScroll = (e) => {
      if (servicesPopoverRef.current && servicesPopoverRef.current.contains(e.target)) {
        return;
      }
      setActiveServicesPopover(null);
    };

    const handleResize = () => {
      setActiveServicesPopover(null);
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [activeServicesPopover]);

  const handleToggleServicesPopover = (e, ord, servicesAllocated, totalPieces, orderKey) => {
    e.stopPropagation();
    if (activeServicesPopover?.orderKey === orderKey) {
      setActiveServicesPopover(null);
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      setActiveServicesPopover({
        orderKey,
        orderNum: ord.order_number || ord.order_id || ord.work_number || (ord.id ? String(ord.id) : '—'),
        orderServiceCategory: ord.service_category || ord.service_type || ord.preference,
        anchorRect: {
          top: rect.top,
          bottom: rect.bottom,
          left: rect.left,
          right: rect.right,
          width: rect.width,
          height: rect.height,
        },
        services: servicesAllocated,
        totalPieces,
      });
    }
  };

  // ── Dynamic Column Management System ──
  const [selectedColumns, setSelectedColumns] = useState(DEFAULT_COLUMN_IDS);
  const [_draftColumns, setDraftColumns] = useState(DEFAULT_COLUMN_IDS);

  useEffect(() => {
    let mounted = true;
    loadColumnPreferences().then((cols) => {
      if (mounted && Array.isArray(cols) && cols.length > 0) {
        const enforced = enforceRequiredColumns(cols);
        setSelectedColumns(enforced);
        setDraftColumns(enforced);
      }
    });
    return () => { mounted = false; };
  }, []);

  const handleToggleColumn = (colId) => {
    if (REQUIRED_COLUMN_IDS.includes(colId)) {
      const colObj = ORDER_COLUMNS.find((c) => c.id === colId);
      showToast?.(`ℹ️ ${colObj?.label || 'This'} is a permanent column and cannot be removed`);
      return;
    }
    setDraftColumns((prev) => {
      const exists = prev.includes(colId);
      let updated;
      if (exists) {
        updated = prev.filter((id) => id !== colId);
      } else {
        updated = [...prev, colId];
      }
      const ordered = enforceRequiredColumns(updated);
      setSelectedColumns(ordered);
      saveColumnPreferences(ordered);
      return ordered;
    });
  };

  const handleSelectAllColumns = () => {
    if (selectedColumns.length === ALL_COLUMN_IDS.length) {
      // Keep only fixed required columns (Order ID, Customer, Actions)
      const fixedOnly = [...REQUIRED_COLUMN_IDS];
      setDraftColumns(fixedOnly);
      setSelectedColumns(fixedOnly);
      saveColumnPreferences(fixedOnly);
      showToast?.('✓ Reset to 3 fixed required columns');
    } else {
      const all = [...ALL_COLUMN_IDS];
      setDraftColumns(all);
      setSelectedColumns(all);
      saveColumnPreferences(all);
      showToast?.('✓ All 17 columns selected');
    }
  };

  const COL_WIDTHS_STORAGE_KEY = 'washdoor_pos_col_widths_v1';
  const [columnWidths, setColumnWidths] = useState(() => {
    try {
      const saved = localStorage.getItem(COL_WIDTHS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch {}
    return {};
  });
  const [resizingColId, setResizingColId] = useState(null);
  const resizeCleanupRef = useRef(null);

  useEffect(() => {
    try {
      if (Object.keys(columnWidths).length === 0) {
        localStorage.removeItem(COL_WIDTHS_STORAGE_KEY);
      } else {
        localStorage.setItem(COL_WIDTHS_STORAGE_KEY, JSON.stringify(columnWidths));
      }
    } catch {}
  }, [columnWidths]);

  useEffect(() => {
    return () => {
      resizeCleanupRef.current?.();
    };
  }, []);

  const handleColResizeStart = (e, colId) => {
    e.preventDefault();
    e.stopPropagation();
    resizeCleanupRef.current?.();

    const startX = e.touches && e.touches.length > 0 ? e.touches[0].clientX : e.clientX;
    const isRtl =
      typeof document !== 'undefined' &&
      (document.dir === 'rtl' || document.body?.classList?.contains('rtl-layout'));

    // Measure actual current widths of all visible columns so adjacent columns stay locked
    const measuredWidths = {};
    const thNodes = tableScrollRef.current?.querySelectorAll('thead th[data-col-id]') || [];
    thNodes.forEach((th) => {
      const id = th.getAttribute('data-col-id');
      if (id) {
        measuredWidths[id] = columnWidths[id] || Math.round(th.getBoundingClientRect().width);
      }
    });

    const targetColDef = ORDER_COLUMNS.find((c) => c.id === colId);
    const fallbackWidth = parseInt(targetColDef?.minWidth, 10) || 150;
    const startWidth = measuredWidths[colId] || columnWidths[colId] || fallbackWidth;
    const minAllowed = 70;
    const maxAllowed = 720;

    setResizingColId(colId);

    const onMove = (moveEvt) => {
      const currentX =
        moveEvt.touches && moveEvt.touches.length > 0
          ? moveEvt.touches[0].clientX
          : moveEvt.clientX;
      if (typeof currentX !== 'number') return;
      const delta = isRtl ? startX - currentX : currentX - startX;
      const nextWidth = Math.max(minAllowed, Math.min(maxAllowed, Math.round(startWidth + delta)));
      setColumnWidths((prev) => ({
        ...measuredWidths,
        ...prev,
        [colId]: nextWidth,
      }));
    };

    const onEnd = () => {
      setResizingColId(null);
      cleanup();
    };

    const cleanup = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
      resizeCleanupRef.current = null;
    };

    resizeCleanupRef.current = cleanup;
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
  };

  const handleResetSingleColumnWidth = (colId) => {
    setColumnWidths((prev) => {
      if (!prev || !(colId in prev)) return prev;
      const copy = { ...prev };
      delete copy[colId];
      // If all remaining columns match default or only 1 was customized, reset cleanly
      if (Object.keys(copy).length === 0) return {};
      const colDef = ORDER_COLUMNS.find((c) => c.id === colId);
      copy[colId] = parseInt(colDef?.minWidth, 10) || 150;
      return copy;
    });
    showToast?.('↺ Column width reset');
  };

  const handleResetDefaultColumns = () => {
    const defs = [...DEFAULT_COLUMN_IDS];
    setDraftColumns(defs);
    setSelectedColumns(defs);
    saveColumnPreferences(defs);
    setColumnWidths({});
    showToast?.('✓ Restored 9 default columns');
  };

  const handleOpenWhatsApp = (order) => {
    const rawMobile = order.mobile_number || order.customer?.mobile_number || '';
    const digits = rawMobile.replace(/\D/g, '');
    const tenDigits = digits.length >= 10 ? digits.slice(-10) : digits;
    if (!/^[6-9]\d{9}$/.test(tenDigits)) {
      showToast?.('⚠️ Invalid or missing 10-digit mobile number for WhatsApp');
      return;
    }
    const custName = order.customer_name || order.customer?.customer_name || 'Valued Customer';
    const orderNum = order.order_number || order.order_id || order.id || 'your order';
    const status = normalizeOrderStatus(order.order_status || order.status || 'Received');
    const total = order.total_amount ?? order.total ?? '';
    const msg = `Hello ${custName}! 👋\nRegarding your Washdoor laundry order ${orderNum} (Status: ${status}${total ? `, Total: ₹${total}` : ''}):\nWe are pleased to serve you. Please let us know if you need any assistance!\n— Washdoor Team`;
    const url = `https://wa.me/91${tenDigits}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    showToast?.(`💬 Opened WhatsApp chat for ${custName} (+91 ${tenDigits})`);
  };

  const isColVisible = (colId) => REQUIRED_COLUMN_IDS.includes(colId) || selectedColumns.includes(colId);

  // Inline Order Edit Modal State (List View Fields, Read-Only when Ready)
  const [editingOrderRecord, setEditingOrderRecord] = useState(null);
  const [editFormData, setEditFormData] = useState(null);
  const [editScheduleErrors, setEditScheduleErrors] = useState({});
  const [showEditQRModal, setShowEditQRModal] = useState(false);

  // Live Active Staff & Pickup/Delivery Master lists for inline Edit Order dropdowns
  const [editStaffList, setEditStaffList] = useState([]);
  const [editStaffLoading, setEditStaffLoading] = useState(false);
  const [editStaffError, setEditStaffError] = useState(null);
  const [editPickupList, setEditPickupList] = useState([]);
  const [editPickupLoading, setEditPickupLoading] = useState(false);
  const [editPickupError, setEditPickupError] = useState(null);

  const loadEditStaffMaster = useCallback(async () => {
    setEditStaffLoading(true);
    setEditStaffError(null);
    const { data, error } = await fetchActiveStaffMaster();
    setEditStaffLoading(false);
    if (error) {
      setEditStaffError(error);
      setEditStaffList([]);
      return;
    }
    setEditStaffList(data || []);
  }, []);

  const loadEditPickupMaster = useCallback(async () => {
    setEditPickupLoading(true);
    setEditPickupError(null);
    const { data, error } = await fetchActivePickupDeliveryMaster();
    setEditPickupLoading(false);
    if (error) {
      setEditPickupError(error);
      setEditPickupList([]);
      return;
    }
    setEditPickupList(data || []);
  }, []);

  useEffect(() => {
    if (!editingOrderRecord) return;
    loadEditStaffMaster();
    loadEditPickupMaster();
  }, [editingOrderRecord, loadEditStaffMaster, loadEditPickupMaster]);

  // Reset Table Scroll When Editing Starts
  useEffect(() => {
    if (editingOrderRecord && tableScrollRef.current) {
      tableScrollRef.current.scrollLeft = 0;
    }
  }, [editingOrderRecord]);

  // Static Side Edit Panel Target Order
  const [sideEditTargetOrder, setSideEditTargetOrder] = useState(null);

  // Dedicated Weight Update Modal Target Order
  const [weightModalTarget, setWeightModalTarget] = useState(null);

  // Dedicated Payment Update Modal Target Order
  const [paymentModalTarget, setPaymentModalTarget] = useState(null);

  // Dedicated GST Update Modal Target Order
  const [gstModalTarget, setGstModalTarget] = useState(null);

  // Dedicated Customer Message Modal Target Order
  const [customerMsgModalTarget, setCustomerMsgModalTarget] = useState(null);

  // Inline Change Status Dropdown open state (rendered via portal to avoid table clipping)
  const [openChangeStatusMenu, setOpenChangeStatusMenu] = useState<{
    rowKey: string;
    order: any;
    workStatus: string;
    top: number;
    left: number;
    minWidth: number;
  } | null>(null);

  useEffect(() => {
    if (!openChangeStatusMenu) return;
    const handleOutside = () => setOpenChangeStatusMenu(null);
    window.addEventListener('click', handleOutside);
    window.addEventListener('scroll', handleOutside, true);
    window.addEventListener('resize', handleOutside);
    return () => {
      window.removeEventListener('click', handleOutside);
      window.removeEventListener('scroll', handleOutside, true);
      window.removeEventListener('resize', handleOutside);
    };
  }, [openChangeStatusMenu]);

  // Quick View Order Modal Target Order
  const [viewOrderTarget, setViewOrderTarget] = useState(null);

  // Status Column Click -> Status & Activity Side Panel State
  const [statusPanelOrder, setStatusPanelOrder] = useState(null);
  const [statusPanelTab, setStatusPanelTab] = useState('details'); // 'details' | 'history' | 'payment' | 'collection'

  useEffect(() => {
    if (!statusPanelOrder) return;
    const onEsc = (e) => {
      if (e.key === 'Escape') setStatusPanelOrder(null);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [statusPanelOrder]);

  // Thermal Receipt / Invoice Modal Target Order
  const [receiptOrderTarget, setReceiptOrderTarget] = useState(null);

  // Expanded Inline Edit Order States (Matching 3-panel UI)
  const [editCatalogCategory, setEditCatalogCategory] = useState('All');
  const [editCatalogSearch, setEditCatalogSearch] = useState('');
  const [editSelectedItem, setEditSelectedItem] = useState(EDIT_CATALOG_ITEMS[0]);
  const [editSelectedService, setEditSelectedService] = useState('Laundry');
  const [editSelectedQty, setEditSelectedQty] = useState(1);
  const [editSelectedRate, setEditSelectedRate] = useState(15);
  const [editCart, setEditCart] = useState([]);
  const [editInspection, setEditInspection] = useState({
    garment: 'Shirt',
    color: '',
    stains: '',
    make: '',
    brand: '',
    fabric: 'Select fabric',
    notes: '',
    photosCount: 0,
  });
  const [editInspectionPhotos, setEditInspectionPhotos] = useState([]);
  const [editInspections, setEditInspections] = useState({});
  const [photoPreviewModal, setPhotoPreviewModal] = useState(null);
  const _editPhotoInputRef = useRef(null);
  const [editActiveTab, setEditActiveTab] = useState('details');

  const _handlePhotoUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const remaining = 6 - editInspectionPhotos.length;
    const toProcess = files.slice(0, Math.max(0, remaining));

    toProcess.forEach((file) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        setEditInspectionPhotos((prev) => [
          ...prev,
          {
            id: `photo_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
            name: file.name,
            tag: 'Stain / Defect',
            url: ev.target.result,
          }
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const _handleRemovePhoto = (photoId) => {
    setEditInspectionPhotos((prev) => prev.filter((p) => p.id !== photoId));
  };

  const editCartSubtotal = useMemo(() => {
    return editCart.reduce((sum, item) => sum + (Number(item.qty) || 0) * (Number(item.rate) || 0), 0);
  }, [editCart]);

  const editCartTax = useMemo(() => {
    return editCartSubtotal * 0.05;
  }, [editCartSubtotal]);

  const editCartGrandTotal = useMemo(() => {
    return editCartSubtotal + editCartTax;
  }, [editCartSubtotal, editCartTax]);

  const editCartTotalPieces = useMemo(() => {
    return editCart.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  }, [editCart]);

  const handleAddEditItemToCart = (itemOverride = null, rateOverride = null) => {
    const targetItem = itemOverride && itemOverride.id ? itemOverride : editSelectedItem;
    if (!targetItem) return;
    const rateToUse = Number(rateOverride !== null ? rateOverride : editSelectedRate) || Number(targetItem.price) || 20;
    const qtyToUse = itemOverride && itemOverride.id ? 1 : Math.max(1, Number(editSelectedQty) || 1);
    const serviceToUse = editSelectedService || 'Laundry';

    setEditCart((prev) => {
      const existingIdx = prev.findIndex(
        (it) => it.id === targetItem.id && it.serviceType === serviceToUse
      );
      if (existingIdx >= 0) {
        const next = [...prev];
        next[existingIdx] = {
          ...next[existingIdx],
          qty: next[existingIdx].qty + qtyToUse,
          rate: rateToUse,
        };
        return next;
      }
      return [
        ...prev,
        {
          id: targetItem.id,
          name: targetItem.name,
          qty: qtyToUse,
          rate: rateToUse,
          serviceType: serviceToUse,
          icon: targetItem.icon || '👕',
        },
      ];
    });
    showToast?.(`Added ${qtyToUse}x ${targetItem.name} (${serviceToUse}) to order cart`);
  };

  const handleRemoveEditCartItem = (idx) => {
    setEditCart((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleOpenEditModal = (ord) => {
    // If clicking on already open order, toggle close
    if (editingOrderRecord && (editingOrderRecord.id === ord.id || editingOrderRecord.order_number === ord.order_number)) {
      setEditingOrderRecord(null);
      setEditFormData(null);
      return;
    }

    const custName = ord.customer_name || ord.customer?.customer_name || '';
    const phone = ord.formatted_mobile || formatPhoneDisplay(ord.mobile_number || ord.customer?.mobile_number) || ord.mobile_number || '';
    const custAddress = ord.address || ord.delivery_address || ord.customer?.address || '';
    const currentStatus = normalizeOrderStatus(ord.order_status || ord.status || 'Received');
    const srv = ord.service_category || ord.service_type || ord.preference || 'Wash & Steam Press';
    const capturedDateStr = ord.captured_date || (ord.created_at ? new Date(ord.created_at).toISOString().slice(0, 10) : '2026-10-28');
    const capturedTimeStr = ord.captured_time || '10:15 AM';
    const orderTypeStr = ord.order_type || 'Walk-in';
    const expectedDeliveryStr = ord.expected_delivery || ord.delivery_date || (ord.target_delivery_date ? new Date(ord.target_delivery_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '') || '30 Oct 2026, 05:00 PM';
    const pickupDeliveryStr = ord.pickup_delivery || '--------';
    const commentsStr = ord.comments || ord.preference_notes || ord.special_instructions || ord.notes || '';
    const totalAmount = Number(ord.total_amount || 0);
    const advancePaid = Number(ord.advance_paid || 0);
    const balanceDue = Number(ord.balance_due !== undefined ? ord.balance_due : Math.max(0, totalAmount - advancePaid));
    const paymentStatus = ord.payment_status || (balanceDue <= 0 ? 'Paid' : advancePaid > 0 ? 'Partially Paid' : 'Unpaid');

    // Parse order items or fallback to empty cart
    let initialCart = [];
    if (ord.items && Array.isArray(ord.items) && ord.items.length > 0) {
      initialCart = ord.items.map((it) => ({
        id: it.id || it.product_id || (it.name ? it.name.toLowerCase().replace(/[^a-z0-9]/g, '_') : 'item'),
        name: it.name || it.item_name || 'Garment',
        qty: Number(it.qty || it.count || 1),
        rate: Number(it.rate || it.unit_price || it.price || 20),
        serviceType: it.serviceType || it.service || 'Laundry',
        icon: it.icon || (it.name?.toLowerCase().includes('steam') ? '♨️' : it.name?.toLowerCase().includes('dry') ? '✨' : it.name?.toLowerCase().includes('starch') ? '👔' : it.name?.toLowerCase().includes('fabric') ? '🌸' : it.name?.toLowerCase().includes('hanger') ? '🏷' : '🧺'),
      }));
    } else if (ord.services_allocated && Array.isArray(ord.services_allocated) && ord.services_allocated.length > 0) {
      initialCart = ord.services_allocated.map((s) => ({
        id: s.name.toLowerCase().replace(/[^a-z0-9]/g, '_'),
        name: s.name,
        qty: Number(s.count || 1),
        rate: 20,
        serviceType: 'Laundry',
        icon: s.icon || (s.name?.toLowerCase().includes('steam') ? '♨️' : s.name?.toLowerCase().includes('dry') ? '✨' : s.name?.toLowerCase().includes('starch') ? '👔' : s.name?.toLowerCase().includes('fabric') ? '🌸' : s.name?.toLowerCase().includes('hanger') ? '🏷' : '🧺'),
      }));
    } else if (!ord.items && !ord.services_allocated) {
      // 6 standard lines matching the user's screenshot (total 9 pieces)
      initialCart = [
        { id: 'normal_wash', name: 'Normal Wash', qty: 3, rate: 20, serviceType: 'Laundry', icon: '🧺' },
        { id: 'steam_press', name: 'Steam Press', qty: 2, rate: 20, serviceType: 'Laundry', icon: '♨️' },
        { id: 'dry_clean', name: 'Dry Clean', qty: 1, rate: 20, serviceType: 'Laundry', icon: '✨' },
        { id: 'starch_finish', name: 'Starch Finish', qty: 1, rate: 20, serviceType: 'Laundry', icon: '👔' },
        { id: 'fabric_softener', name: 'Fabric Softener', qty: 1, rate: 20, serviceType: 'Laundry', icon: '🌸' },
        { id: 'hanger_packaging', name: 'Hanger Packaging', qty: 1, rate: 20, serviceType: 'Laundry', icon: '🏷' },
      ];
    }
    setEditCart(initialCart);
    setEditSelectedService(initialCart[0]?.serviceType || 'Laundry');
    const initialPhotos = (ord.photos && ord.photos.length > 0)
      ? ord.photos
      : (ord.inspection?.photos && ord.inspection.photos.length > 0)
      ? ord.inspection.photos
      : [];
    setEditInspectionPhotos(initialPhotos);
    setEditInspection(ord.inspection || {
      garment: 'Shirt',
      color: '',
      stains: '',
      make: '',
      brand: '',
      fabric: 'Select fabric',
      notes: '',
      photosCount: initialPhotos.length,
    });

    // Parse existing garment inspection records
    let initialInspections = {};
    if (ord.garment_inspections && typeof ord.garment_inspections === 'object') {
      initialInspections = { ...ord.garment_inspections };
    } else if (ord.inspections && typeof ord.inspections === 'object' && !Array.isArray(ord.inspections)) {
      initialInspections = { ...ord.inspections };
    } else if (ord.items && Array.isArray(ord.items)) {
      ord.items.forEach((it) => {
        if (it.inspections && Array.isArray(it.inspections)) {
          it.inspections.forEach((insp) => {
            if (insp.id) initialInspections[insp.id] = insp;
          });
        }
      });
    }
    setEditInspections(initialInspections);

    setEditActiveTab('details');

    const pickupSplit = splitIsoToLocalDateAndTime(ord.scheduled_pickup_at);
    const deliverySplit = splitIsoToLocalDateAndTime(ord.scheduled_delivery_at);
    setEditScheduleErrors({});
    setEditingOrderRecord(ord);
    setEditFormData({
      id: ord.id || ord.order_number,
      order_number: ord.order_number || ord.order_id || ord.id,
      customer_name: custName,
      mobile_number: phone,
      address: custAddress,
      service_category: srv,
      status: currentStatus,
      order_status: currentStatus,
      captured_date: capturedDateStr,
      captured_time: capturedTimeStr,
      order_type: orderTypeStr,
      expected_delivery: expectedDeliveryStr,
      scheduled_pickup_at: ord.scheduled_pickup_at || null,
      scheduled_delivery_at: ord.scheduled_delivery_at || null,
      scheduled_pickup_date: pickupSplit.date,
      scheduled_pickup_time: pickupSplit.time,
      scheduled_delivery_date: deliverySplit.date,
      scheduled_delivery_time: deliverySplit.time,
      initial_scheduled_pickup_at: ord.scheduled_pickup_at || null,
      pickup_delivery: pickupDeliveryStr,
      comments: commentsStr,
      total_amount: totalAmount,
      advance_paid: advancePaid,
      balance_due: balanceDue,
      payment_status: paymentStatus,
      assigned_driver: ord.assigned_driver || 'Ramesh Kumar (Route 4)',
      assigned_driver_full: ord.assigned_driver_full || '',
      attend_staff_id: ord.attend_staff_id || '',
      attend_staff_name: ord.attend_staff_name || ord.status_updated_by || ord.assigned_staff || '',
      assigned_pickup_person_id: ord.assigned_pickup_person_id || '',
      assigned_pickup_delivery_person: ord.assigned_pickup_delivery_person || ord.assigned_driver || '',
      collected_by_person: ord.collected_by_person || '',
      factory_hub: ord.factory_hub || ord.factory_outlet || 'Factory Outlet Unit 1 (Main Processing Plant)',
      factory_outlet: ord.factory_outlet || ord.factory_hub || 'Factory Outlet Unit 1 (Main Processing Plant)',
      store_outlet: ord.store_outlet || 'Store Outlet #1 (Central Vellore Main)',
      factory_manifest_no: ord.factory_manifest_no || (ord.order_number ? 'MF-' + ord.order_number.replace(/\D/g, '').padStart(5, '0') : 'MF-00108'),
      factory_gate_in: ord.factory_gate_in || '',
      factory_gate_out: ord.factory_gate_out || '',
      factory_supervisor: ord.factory_supervisor || 'Murugan (Plant Supervisor)',
      vehicle_name: ord.vehicle_name || 'TN-23-AX-8910 (Tata Ace Mini Van)',
      mode_of_transport: ord.mode_of_transport || 'Van',
      route_from_to: ord.route_from_to || 'Store Central (Vellore Main) → Factory Plant Unit 1',
      route_return: ord.route_return || 'Factory Plant Unit 1 → Store Central (Vellore Main)',
      collected_by_staff: ord.collected_by_staff || ord.assigned_staff || 'Murugan (Plant Supervisor)',
      plant_transit_status: ord.plant_transit_status || 'Washing in Progress',
      rack_shelf_location: ord.rack_shelf_location || 'Bin B-14 (Hanger Rail 2)',
      weight_kg: ord.weight_kg || 3.8,
      pickup_status: ord.pickup_status || '',
      assigned_for_pickup: Boolean(ord.assigned_for_pickup),
      audit_logs: ord.audit_logs || ord.logs || [],
      logs: ord.logs || ord.audit_logs || [],
      rawOrder: ord,
    });
  };

  // Quick status update that instantly updates the order in the list page
  const handleQuickStatusUpdate = (newStatus) => {
    if (!editingOrderRecord || !newStatus) return;
    const normalized = normalizeOrderStatus(newStatus);
    const nowIso = new Date().toISOString();
    const staffActor = (editFormData?.attend_staff_name || editingOrderRecord.attend_staff_name || editingOrderRecord.assigned_staff || 'Counter Staff').trim();
    const pickupPerson = (editFormData?.assigned_pickup_delivery_person || editingOrderRecord.assigned_pickup_delivery_person || editingOrderRecord.assigned_driver || '').trim();
    const prevHistory = Array.isArray(editingOrderRecord.activity_history) && editingOrderRecord.activity_history.length > 0
      ? editingOrderRecord.activity_history
      : (Array.isArray(editingOrderRecord.audit_logs) ? editingOrderRecord.audit_logs : []);
    const statusEvent = {
      id: `act_status_${Date.now()}`,
      type: normalized === 'Delivered' ? 'collection' : 'status',
      title: normalized === 'Delivered' ? 'Order Delivered' : 'Status Updated',
      detail: normalized === 'Delivered'
        ? `Garments delivered (${pickupPerson || editFormData?.customer_name || editingOrderRecord.customer_name || 'Customer'})`
        : `${normalized}`,
      staff: staffActor,
      timestamp: nowIso,
    };
    const nextHistory = [statusEvent, ...prevHistory];
    const updatedOrder = {
      ...editingOrderRecord,
      status: normalized,
      order_status: normalized,
      attend_staff_name: staffActor,
      assigned_staff: staffActor,
      assigned_pickup_delivery_person: pickupPerson,
      assigned_driver: pickupPerson || editingOrderRecord.assigned_driver,
      status_updated_at: nowIso,
      status_updated_by: staffActor,
      activity_history: nextHistory,
      audit_logs: nextHistory,
      logs: nextHistory,
      updated_at: nowIso,
      ...(normalized === 'Delivered' ? {
        collection_at: editingOrderRecord.collection_at || nowIso,
        delivered_at: editingOrderRecord.delivered_at || nowIso,
        collected_by_person: editFormData?.collected_by_person || pickupPerson || editFormData?.customer_name || editingOrderRecord.customer_name || 'Customer',
      } : {}),
      ...(editFormData ? {
        customer_name: editFormData.customer_name,
        mobile_number: editFormData.mobile_number,
        address: editFormData.address,
        order_type: editFormData.order_type,
        expected_delivery: editFormData.expected_delivery,
        comments: editFormData.comments,
      } : {}),
    };

    setEditFormData((prev) => (prev ? { ...prev, status: normalized, order_status: normalized, activity_history: nextHistory } : null));
    setEditingOrderRecord(updatedOrder);

    if (onUpdateOrder) {
      onUpdateOrder(updatedOrder);
    } else {
      try {
        const cached = localStorage.getItem('washdoor_orders_cache');
        if (cached) {
          const list = JSON.parse(cached);
          const nextList = list.map((o) => (o.id === updatedOrder.id || o.order_number === updatedOrder.order_number) ? updatedOrder : o);
          localStorage.setItem('washdoor_orders_cache', JSON.stringify(nextList));
        }
      } catch {}
      onOrderCreated?.(updatedOrder);
    }

    // Direct Supabase persistence
    const ordKey = updatedOrder.order_number || updatedOrder.id || updatedOrder.work_number;
    if (ordKey) {
      updateOrderInSupabase(ordKey, {
        status: normalized,
        customerName: updatedOrder.customer_name,
        mobileNumber: updatedOrder.mobile_number,
        address: updatedOrder.address,
        orderNotes: updatedOrder.comments,
        attend_staff_name: staffActor,
        assignedStaff: staffActor,
        assigned_pickup_delivery_person: pickupPerson,
        assigned_driver: pickupPerson || updatedOrder.assigned_driver,
        status_updated_at: nowIso,
        status_updated_by: staffActor,
        activity_history: nextHistory,
        collection_at: updatedOrder.collection_at,
        collected_by_person: updatedOrder.collected_by_person,
      }).catch((e) => console.warn('Supabase status update note:', e));
    }

    showToast?.(`✅ Order ${updatedOrder.order_number || updatedOrder.id} status updated to "${normalized}"!`);
  };

  const handleSaveOrderEdit = (e) => {
    e?.preventDefault();
    if (!editFormData || !editingOrderRecord) return;

    const totalPieces = editCart.reduce((sum, it) => sum + (Number(it.qty) || 0), 0);
    const subtotal = editCart.reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0);
    const taxAmount = subtotal * 0.05;
    const grandTotal = subtotal + taxAmount;
    const advancePaidVal = Number(editFormData.advance_paid || 0);

    if (advancePaidVal > grandTotal) {
      showToast?.(`⚠️ Advance paid (₹${advancePaidVal.toFixed(2)}) cannot exceed grand total (₹${grandTotal.toFixed(2)})`);
      return;
    }

    let resolvedScheduledPickupAt = editFormData.scheduled_pickup_at || null;
    let resolvedScheduledDeliveryAt = editFormData.scheduled_delivery_at || null;
    if (isOnCallOrderType(editFormData.order_type)) {
      const schedResult = validateOnCallSchedule({
        pickupDate: editFormData.scheduled_pickup_date,
        pickupTime: editFormData.scheduled_pickup_time,
        deliveryDate: editFormData.scheduled_delivery_date,
        deliveryTime: editFormData.scheduled_delivery_time,
        isNewOrder: false,
        initialPickupIso: editFormData.initial_scheduled_pickup_at || null,
      });
      if (!schedResult.isValid) {
        setEditScheduleErrors(schedResult.errors);
        showToast?.(`⚠️ ${Object.values(schedResult.errors)[0]}`);
        return;
      }
      setEditScheduleErrors({});
      resolvedScheduledPickupAt = schedResult.scheduled_pickup_at;
      resolvedScheduledDeliveryAt = schedResult.scheduled_delivery_at;
    }

    const nowIso = new Date().toISOString();
    const staffActor = (editFormData.attend_staff_name || editingOrderRecord.attend_staff_name || editingOrderRecord.assigned_staff || 'Counter Staff').trim();
    const pickupPerson = (editFormData.assigned_pickup_delivery_person || editingOrderRecord.assigned_pickup_delivery_person || editFormData.assigned_driver || '').trim();
    const prevHistory = Array.isArray(editFormData.activity_history) && editFormData.activity_history.length > 0
      ? [...editFormData.activity_history]
      : (Array.isArray(editingOrderRecord.activity_history) && editingOrderRecord.activity_history.length > 0
        ? [...editingOrderRecord.activity_history]
        : (Array.isArray(editingOrderRecord.audit_logs) ? [...editingOrderRecord.audit_logs] : []));
    const addedEvents = [];

    if (normalizeOrderStatus(editFormData.status) !== normalizeOrderStatus(editingOrderRecord.order_status || editingOrderRecord.status)) {
      addedEvents.push({
        id: `act_status_${Date.now()}`,
        type: normalizeOrderStatus(editFormData.status) === 'Delivered' ? 'collection' : 'status',
        title: normalizeOrderStatus(editFormData.status) === 'Delivered' ? 'Order Delivered' : 'Status Updated',
        detail: normalizeOrderStatus(editFormData.status) === 'Delivered'
          ? `Garments delivered (${pickupPerson || editFormData.customer_name || 'Customer'})`
          : `${normalizeOrderStatus(editFormData.status)}`,
        staff: staffActor,
        timestamp: nowIso,
      });
    }

    const prevCartSig = (editingOrderRecord.items || []).map((i) => `${i.name}:${i.qty}:${i.serviceType || i.service || ''}`).join('|');
    const nextCartSig = editCart.map((i) => `${i.name}:${i.qty}:${i.serviceType || ''}`).join('|');
    if (prevCartSig !== nextCartSig) {
      const breakdownText = formatServiceBreakdown(editCart, editFormData.service_category || editingOrderRecord.service_category || 'Laundry', true);
      addedEvents.push({
        id: `act_svc_${Date.now() + 1}`,
        type: 'service',
        title: 'Service Updated',
        detail: breakdownText || `Garments updated (${totalPieces} pcs)`,
        staff: staffActor,
        timestamp: nowIso,
      });
    }

    if (advancePaidVal > 0 && (advancePaidVal !== Number(editingOrderRecord.advance_paid || 0) || editFormData.payment_status !== editingOrderRecord.payment_status)) {
      addedEvents.push({
        id: `act_pay_${Date.now() + 2}`,
        type: 'payment',
        title: 'Payment Received',
        detail: `${currencySymbol}${advancePaidVal.toFixed(2)} received via ${editFormData.payment_method || editingOrderRecord.payment_method || 'Cash'}`,
        staff: staffActor,
        timestamp: nowIso,
      });
    }

    const combinedHistory = [...addedEvents, ...prevHistory];
    const resolvedPaymentAt = advancePaidVal > 0
      ? (advancePaidVal !== Number(editingOrderRecord.advance_paid || 0) ? nowIso : (editingOrderRecord.payment_received_at || nowIso))
      : editingOrderRecord.payment_received_at || null;
    const isNowDelivered = normalizeOrderStatus(editFormData.status) === 'Delivered';
    const resolvedCollectionAt = isNowDelivered
      ? (editingOrderRecord.collection_at || nowIso)
      : (editingOrderRecord.collection_at || null);
    const resolvedCollectedBy = isNowDelivered
      ? (editFormData.collected_by_person || pickupPerson || editFormData.customer_name || 'Customer')
      : (editFormData.collected_by_person || editingOrderRecord.collected_by_person || '');

    const updatedOrder = {
      ...editingOrderRecord,
      customer_name: editFormData.customer_name,
      mobile_number: editFormData.mobile_number,
      address: editFormData.address,
      service_category: editFormData.service_category,
      status: editFormData.status,
      order_status: editFormData.status,
      attend_staff_id: editFormData.attend_staff_id || null,
      attend_staff_name: staffActor,
      assigned_staff: staffActor,
      assigned_pickup_person_id: editFormData.assigned_pickup_person_id || null,
      assigned_pickup_delivery_person: pickupPerson,
      status_updated_at: nowIso,
      status_updated_by: staffActor,
      activity_history: combinedHistory,
      payment_received_at: resolvedPaymentAt,
      payment_received_by: advancePaidVal > 0 ? staffActor : (editingOrderRecord.payment_received_by || ''),
      collection_at: resolvedCollectionAt,
      collected_by_person: resolvedCollectedBy,
      updated_at: nowIso,
      captured_date: editFormData.captured_date,
      captured_time: editFormData.captured_time,
      order_type: editFormData.order_type,
      expected_delivery: editFormData.expected_delivery,
      scheduled_pickup_at: isOnCallOrderType(editFormData.order_type) ? resolvedScheduledPickupAt : editingOrderRecord.scheduled_pickup_at || null,
      scheduled_delivery_at: isOnCallOrderType(editFormData.order_type) ? resolvedScheduledDeliveryAt : editingOrderRecord.scheduled_delivery_at || null,
      pickup_delivery: editFormData.pickup_delivery,
      comments: editFormData.comments,
      special_instructions: editFormData.comments,
      notes: editFormData.comments,
      items: editCart.map((it) => ({
        ...it,
        inspections: Object.values(editInspections).filter((p) => p.cartItemId === it.id),
      })),
      services_allocated: editCart.map((it) => ({
        name: it.name,
        count: it.qty,
        serviceType: it.serviceType || it.service || 'Laundry',
        service: it.serviceType || it.service || 'Laundry',
        icon: it.icon,
      })),
      item_count: totalPieces,
      total_pieces: totalPieces,
      subtotal: subtotal,
      tax_amount: taxAmount,
      total_amount: grandTotal,
      advance_paid: Number(editFormData.advance_paid || 0),
      balance_due: Math.max(0, grandTotal - Number(editFormData.advance_paid || 0)),
      payment_status: editFormData.payment_status,
      customer: {
        ...(editingOrderRecord.customer || {}),
        customer_name: editFormData.customer_name,
        mobile_number: editFormData.mobile_number,
        address: editFormData.address,
      },
      photos: Object.values(editInspections).flatMap((p) => p.photos || []),
      garment_inspections: editInspections,
      inspections: editInspections,
      inspection: {
        ...editInspection,
        photos: Object.values(editInspections).flatMap((p) => p.photos || []),
        photosCount: Object.values(editInspections).flatMap((p) => p.photos || []).length,
      },
      assigned_driver: pickupPerson || editFormData.assigned_driver || editingOrderRecord.assigned_driver,
      assigned_driver_full: editFormData.assigned_driver_full || editingOrderRecord.assigned_driver_full,
      pickup_status: editFormData.pickup_status || editingOrderRecord.pickup_status,
      assigned_for_pickup: editFormData.assigned_for_pickup || Boolean(pickupPerson) || editingOrderRecord.assigned_for_pickup,
      audit_logs: combinedHistory,
      logs: combinedHistory,
    };

    if (onUpdateOrder) {
      onUpdateOrder(updatedOrder);
    } else {
      try {
        const cached = localStorage.getItem('washdoor_orders_cache');
        if (cached) {
          const list = JSON.parse(cached);
          const nextList = list.map((o) => (o.id === updatedOrder.id || o.order_number === updatedOrder.order_number) ? updatedOrder : o);
          localStorage.setItem('washdoor_orders_cache', JSON.stringify(nextList));
        }
      } catch {}
      onOrderCreated?.(updatedOrder);
    }

    // Direct Supabase update
    const saveKey = updatedOrder.order_number || updatedOrder.id || updatedOrder.work_number;
    if (saveKey) {
      updateOrderInSupabase(saveKey, {
        status: updatedOrder.status,
        orderStatus: updatedOrder.status,
        customerName: updatedOrder.customer_name,
        mobileNumber: updatedOrder.mobile_number,
        address: updatedOrder.address,
        orderType: updatedOrder.order_type,
        expectedDelivery: updatedOrder.expected_delivery,
        deliveryDate: updatedOrder.expected_delivery,
        ...(isOnCallOrderType(updatedOrder.order_type)
          ? {
              scheduled_pickup_at: updatedOrder.scheduled_pickup_at,
              scheduled_delivery_at: updatedOrder.scheduled_delivery_at,
            }
          : {}),
        serviceCategory: updatedOrder.service_category,
        orderNotes: updatedOrder.comments,
        subtotal: subtotal,
        taxAmount: taxAmount,
        totalAmount: grandTotal,
        advancePaid: Number(editFormData.advance_paid || 0),
        paymentStatus: editFormData.payment_status,
        paymentMethod: editFormData.payment_method || updatedOrder.payment_method || 'Cash',
        assignedStaff: staffActor,
        attend_staff_id: editFormData.attend_staff_id || null,
        attend_staff_name: staffActor,
        assigned_pickup_person_id: editFormData.assigned_pickup_person_id || null,
        assigned_pickup_delivery_person: pickupPerson,
        assigned_driver: pickupPerson || updatedOrder.assigned_driver,
        status_updated_at: nowIso,
        status_updated_by: staffActor,
        activity_history: combinedHistory,
        payment_received_at: resolvedPaymentAt,
        payment_received_by: advancePaidVal > 0 ? staffActor : (editingOrderRecord.payment_received_by || ''),
        collection_at: resolvedCollectionAt,
        collected_by_person: resolvedCollectedBy,
        items: updatedOrder.items,
        garment_inspections: editInspections,
        factory_hub: editFormData.factory_hub || editFormData.factory_outlet,
        factory_outlet: editFormData.factory_outlet || editFormData.factory_hub,
        store_outlet: editFormData.store_outlet,
        factory_manifest_no: editFormData.factory_manifest_no,
        factory_gate_in: editFormData.factory_gate_in,
        factory_gate_out: editFormData.factory_gate_out,
        factory_supervisor: editFormData.factory_supervisor,
        vehicle_name: editFormData.vehicle_name,
        mode_of_transport: editFormData.mode_of_transport,
        route_from_to: editFormData.route_from_to,
        route_return: editFormData.route_return,
        collected_by_staff: editFormData.collected_by_staff,
        plant_transit_status: editFormData.plant_transit_status,
        rackShelfLocation: editFormData.rack_shelf_location,
        rack_shelf_location: editFormData.rack_shelf_location,
        weight_kg: editFormData.weight_kg,
      }).catch((e) => console.warn('Supabase saveOrder update note:', e));
    }

    showToast?.(`✅ Order ${updatedOrder.order_number || updatedOrder.id} updated successfully!`);
    setEditingOrderRecord(null);
    setEditFormData(null);
  };

  const handleDirectRowStatusChange = (ord, newStatus) => {
    if (!ord || !newStatus) return;
    const normalizedNext = normalizeOrderStatus(newStatus);
    const nowIso = new Date().toISOString();
    const staffActor = (ord.attend_staff_name || ord.assigned_staff || 'Counter Staff').trim();
    const prevHistory = Array.isArray(ord.activity_history) && ord.activity_history.length > 0
      ? ord.activity_history
      : (Array.isArray(ord.audit_logs) ? ord.audit_logs : []);

    const newEntry = {
      id: `act_st_${Date.now()}`,
      type: 'status',
      title: `Status updated to ${normalizedNext}`,
      detail: `Changed via Change Status column (${normalizedNext})`,
      staff: staffActor,
      timestamp: nowIso,
    };

    const updatedOrder = {
      ...ord,
      status: normalizedNext,
      order_status: normalizedNext,
      status_updated_at: nowIso,
      status_updated_by: staffActor,
      delivered_at: normalizedNext === 'Delivered' ? (ord.delivered_at || nowIso) : ord.delivered_at,
      activity_history: [newEntry, ...prevHistory],
    };

    if (onUpdateOrder) {
      onUpdateOrder(updatedOrder);
    } else {
      try {
        const cached = localStorage.getItem('washdoor_orders_cache');
        if (cached) {
          const list = JSON.parse(cached);
          const nextList = list.map((o) =>
            (o.id === updatedOrder.id || o.order_number === updatedOrder.order_number) ? updatedOrder : o
          );
          localStorage.setItem('washdoor_orders_cache', JSON.stringify(nextList));
        }
      } catch {}
      onOrderCreated?.(updatedOrder);
    }

    const saveKey = updatedOrder.order_number || updatedOrder.id || updatedOrder.work_number;
    if (saveKey) {
      updateOrderInSupabase(saveKey, {
        status: normalizedNext,
        order_status: normalizedNext,
        status_updated_at: nowIso,
        status_updated_by: staffActor,
      }).catch(() => {});
    }

    setOpenChangeStatusMenu(null);
    showToast?.(`⚡ Order ${updatedOrder.order_number || updatedOrder.order_id || ''} status updated to ${normalizedNext}`);
  };

  const handleAssignDriverSubmit = ({ order, selectedDriver, selectedDriverRecord, driverZone }) => {
    const driverName = selectedDriverRecord?.name || selectedDriver.split(' (')[0] || selectedDriver;
    const driverId = selectedDriverRecord?.uniqueId || null;
    const effectiveZone = driverZone || selectedDriverRecord?.zone || order.driver_zone || order.zone || '';
    const nowFormatted = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const pickupLog = {
      id: `log_pickup_${Date.now()}`,
      title: 'Assigned for Pickup',
      detail: `Pickup scheduled with ${selectedDriver}`,
      author: 'Store Dispatcher',
      time: nowFormatted,
      type: 'pickup',
      status: 'Assigned for Pickup',
    };

    const prevLogs = order.audit_logs || order.logs || [];
    const updatedLogs = [pickupLog, ...prevLogs.filter((l) => l.title !== 'Assigned for Pickup')];

    const updatedOrder = {
      ...order,
      assigned_for_pickup: true,
      pickup_status: 'Assigned for Pickup',
      assigned_pickup_person_id: driverId,
      assigned_pickup_delivery_person: driverName,
      assigned_driver: driverName,
      assigned_driver_full: selectedDriver,
      driver_zone: effectiveZone,
      zone: effectiveZone,
      pickup_delivery: `Assigned: ${driverName}`,
      audit_logs: updatedLogs,
      logs: updatedLogs,
      timeline: updatedLogs,
      updated_at: new Date().toISOString(),
    };

    if (onUpdateOrder) {
      onUpdateOrder(updatedOrder);
    } else {
      try {
        const cached = localStorage.getItem('washdoor_orders_cache');
        if (cached) {
          const list = JSON.parse(cached);
          const nextList = list.map((o) =>
            (o.id === updatedOrder.id || o.order_number === updatedOrder.order_number) ? updatedOrder : o
          );
          localStorage.setItem('washdoor_orders_cache', JSON.stringify(nextList));
        }
      } catch {}
      onOrderCreated?.(updatedOrder);
    }

    if (editingOrderRecord && (editingOrderRecord.id === updatedOrder.id || editingOrderRecord.order_number === updatedOrder.order_number)) {
      setEditingOrderRecord(updatedOrder);
      setEditFormData((prev) => prev ? {
        ...prev,
        assigned_pickup_person_id: driverId,
        assigned_pickup_delivery_person: driverName,
        assigned_driver: driverName,
        assigned_driver_full: selectedDriver,
        pickup_status: 'Assigned for Pickup',
        assigned_for_pickup: true,
        pickup_delivery: `Assigned: ${driverName}`,
      } : prev);
    }

    showToast?.(`✅ ${driverName} assigned to Order ${updatedOrder.order_number || updatedOrder.order_id}!`);

    const saveKey = updatedOrder.order_number || updatedOrder.id || updatedOrder.work_number;
    if (saveKey) {
      updateOrderInSupabase(saveKey, {
        status: updatedOrder.status,
        orderStatus: updatedOrder.status,
        customerName: updatedOrder.customer_name,
        mobileNumber: updatedOrder.mobile_number,
        assignedStaff: driverName,
        pickupStatus: 'Assigned for Pickup',
        pickupDelivery: `Assigned: ${driverName}`,
        updated_at: new Date().toISOString(),
      }).catch((e) => console.warn('Supabase driver assign note:', e));
    }
  };

  // Graphical Action Modal States
  const [scheduleOrderTarget, setScheduleOrderTarget] = useState(null);
  const [assignDriverTarget, setAssignDriverTarget] = useState(null);
  const [_scheduleType, _setScheduleType] = useState('Delivery');
  const [_scheduleDate, _setScheduleDate] = useState('2026-10-30');
  const [_scheduleSlot, _setScheduleSlot] = useState('Evening (04:00 PM - 07:00 PM)');
  const [_selectedDriver, _setSelectedDriver] = useState('Ramesh Kumar (Van #1 • Zone 1)');

  // Catalog State
  const [catalogItems, setCatalogItems] = useState(DEFAULT_PRODUCTS);
  const [activeCategory, setActiveCategory] = useState('All Items');
  const [catalogSearch, setCatalogSearch] = useState('');

  // Cart State
  const [cart, setCart] = useState([]);
  const [specialNotes, setSpecialNotes] = useState('');
  const [taxExemption, setTaxExemption] = useState(false);
  const [discountPercent, setDiscountPercent] = useState(0);

  // Customer State
  const [customerMode, setCustomerMode] = useState('search'); // 'search' | 'walk-in'
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [customerResults, setCustomerResults] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [walkinName, setWalkinName] = useState('');
  const [walkinPhone, setWalkinPhone] = useState('');
  const [walkinAddress, setWalkinAddress] = useState('');

  // Service Details State
  const [serviceCategory, setServiceCategory] = useState('Laundry');
  const [intakeType, setIntakeType] = useState('Walk-In');
  const [pickupDate, setPickupDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [deliveryDate, setDeliveryDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  });
  const [intakeAttendStaff, setIntakeAttendStaff] = useState('');
  const [intakePickupPerson, setIntakePickupPerson] = useState('');

  // System sequence & submission state
  const [nextOrderNum, setNextOrderNum] = useState('ORDER-00001');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Held Orders State
  const [heldOrders, setHeldOrders] = useState(() => {
    try {
      const stored = localStorage.getItem('washdoor_pos_held_orders');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const [isHeldModalOpen, setIsHeldModalOpen] = useState(false);

  // Sync held orders to localStorage
  const saveHeldOrders = (list) => {
    setHeldOrders(list);
    try {
      localStorage.setItem('washdoor_pos_held_orders', JSON.stringify(list));
    } catch {}
  };

  // Fetch sequence and products on mount
  useEffect(() => {
    getNextOrderId().then((num) => {
      if (num) setNextOrderNum(num);
    });

    getProducts().then((res) => {
      if (res?.data && res.data.length > 0) {
        setCatalogItems(res.data);
      }
    });
  }, []);

  // Debounced search for customers
  useEffect(() => {
    if (!customerSearchQuery.trim() || customerSearchQuery.length < 2) {
      setCustomerResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      const results = await searchCustomers(customerSearchQuery.trim());
      const list = Array.isArray(results) ? results : (results?.data || []);
      setCustomerResults(list.slice(0, 5));
    }, 250);

    return () => clearTimeout(timer);
  }, [customerSearchQuery]);

  // Close top dropdowns on outside click or Escape key
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (!e.target.closest('.pos-filter-dropdown-container') && !e.target.closest('.pos-column-dropdown-container')) {
        setActiveTopDropdown(null);
      }
    };
    const handleEscapeKey = (e) => {
      if (e.key === 'Escape') {
        setActiveTopDropdown(null);
        if (scheduleOrderTarget) setScheduleOrderTarget(null);
        if (assignDriverTarget) setAssignDriverTarget(null);
      }
    };
    document.addEventListener('click', handleOutsideClick);
    document.addEventListener('keydown', handleEscapeKey);
    return () => {
      document.removeEventListener('click', handleOutsideClick);
      document.removeEventListener('keydown', handleEscapeKey);
    };
  }, [scheduleOrderTarget, assignDriverTarget]);

  // Compute live counts for Status Filter Pills (Order Received, In Progress, Ready, Delivered, Cancelled)
  const statusCounts = useMemo(() => {
    const counts = {
      all: orders.length,
      received: 0,
      inProgress: 0,
      ready: 0,
      delivered: 0,
      cancelled: 0,
    };
    orders.forEach((o) => {
      const norm = normalizeOrderStatus(o.order_status || o.status);
      if (norm === 'Order Received') counts.received++;
      else if (norm === 'In Progress') counts.inProgress++;
      else if (norm === 'Ready') counts.ready++;
      else if (norm === 'Delivered') counts.delivered++;
      else if (norm === 'Cancelled') counts.cancelled++;
    });
    return counts;
  }, [orders]);

  // Full filtered list of orders for the Orders List view
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      // 1. Status Filter (Only All Orders, Received, In Progress, Ready, Delivered, Cancelled)
      if (activeStatusTab !== 'All' && activeStatusTab !== 'All Orders') {
        const norm = normalizeOrderStatus(o.order_status || o.status);
        if (norm !== activeStatusTab) return false;
      }

      // 2. Search Filter (Centralized search: Order ID, Customer Name, Mobile Number, Address, Services)
      if (topSearchQuery && topSearchQuery.trim()) {
        const rawQ = topSearchQuery.trim().toLowerCase();
        const cleanDigits = rawQ.replace(/\D/g, '');
        const num = String(o.order_number || o.order_id || o.id || '').toLowerCase();
        const numDigits = num.replace(/\D/g, '');
        const name = String(o.customer_name || o.customer?.customer_name || '').toLowerCase();
        const phone = String(o.mobile_number || o.customer?.mobile_number || o.formatted_mobile || '').replace(/\D/g, '');
        const addr = String(o.address || o.delivery_address || o.customer?.address || o.customer?.streetArea || '').toLowerCase();
        const srv = String(o.service_category || o.preference || o.service_type || '').toLowerCase();

        const matchNum = num.includes(rawQ) || (cleanDigits.length > 0 && numDigits.includes(cleanDigits));
        const matchName = name.includes(rawQ);
        const matchPhone = cleanDigits.length > 0 && phone.includes(cleanDigits);
        const matchAddr = addr.includes(rawQ);
        const matchSrv = srv.includes(rawQ);

        if (!matchNum && !matchName && !matchPhone && !matchAddr && !matchSrv) return false;
      }

      // 3. Service Filter
      if (serviceFilter && serviceFilter !== 'All Services') {
        const srv = String(o.service_category || o.preference || o.service_type || '').toLowerCase();
        if (!srv.includes(serviceFilter.toLowerCase())) return false;
      }

      // 4. Date Filter
      if (dateFilter && dateFilter !== 'All Time') {
        const orderDateStr = o.intake_date || o.created_at;
        if (orderDateStr) {
          const d = new Date(orderDateStr);
          const today = new Date();
          if (dateFilter === 'Today') {
            if (d.toDateString() !== today.toDateString()) return false;
          } else if (dateFilter === 'Yesterday') {
            const y = new Date();
            y.setDate(today.getDate() - 1);
            if (d.toDateString() !== y.toDateString()) return false;
          } else if (dateFilter === 'Last 7 Days') {
            const diff = (today - d) / (1000 * 60 * 60 * 24);
            if (diff > 7 || diff < 0) return false;
          } else if (dateFilter === 'This Month') {
            if (d.getMonth() !== today.getMonth() || d.getFullYear() !== today.getFullYear()) return false;
          }
        }
      }

      return true;
    });
  }, [orders, activeStatusTab, topSearchQuery, serviceFilter, dateFilter]);

  // ── Orders Pagination ──
  const [ordersPageSizeKey, setOrdersPageSizeKey] = useState('5');
  const [ordersPage, setOrdersPage] = useState(1);
  const ORDERS_PER_PAGE = ordersPageSizeKey === 'all' ? Math.max(filteredOrders.length, 1) : parseInt(ordersPageSizeKey, 10);

  // Reset to page 1 whenever filters or page size change
  useEffect(() => {
    setOrdersPage(1);
  }, [activeStatusTab, topSearchQuery, serviceFilter, dateFilter, ordersPageSizeKey]);

  // Global 'N' keyboard shortcut to quickly initiate new order creation
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.key === 'n' || e.key === 'N') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const activeTag = document.activeElement ? document.activeElement.tagName.toUpperCase() : '';
        const isEditable = document.activeElement ? document.activeElement.isContentEditable : false;
        if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag) && !isEditable) {
          e.preventDefault();
          if (onCreateOrder) {
            onCreateOrder();
          } else {
            handleResetRegister();
            const walkinInput = document.getElementById('walkinNameInput');
            if (walkinInput) walkinInput.focus();
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onCreateOrder]);

  const ordersTotalPages = Math.max(1, Math.ceil(filteredOrders.length / ORDERS_PER_PAGE));
  const paginatedOrders = useMemo(() => {
    if (ordersPageSizeKey === 'all') return filteredOrders;
    const start = (ordersPage - 1) * ORDERS_PER_PAGE;
    return filteredOrders.slice(start, start + ORDERS_PER_PAGE);
  }, [filteredOrders, ordersPage, ordersPageSizeKey, ORDERS_PER_PAGE]);

  // Filter products by category and search
  const filteredProducts = useMemo(() => {
    return catalogItems.filter((item) => {
      const matchesCategory =
        activeCategory === 'All Items' ||
        item.category === activeCategory ||
        item.secondaryCategory === activeCategory;
      const matchesSearch =
        !catalogSearch.trim() ||
        item.name.toLowerCase().includes(catalogSearch.toLowerCase().trim()) ||
        item.category.toLowerCase().includes(catalogSearch.toLowerCase().trim());
      return matchesCategory && matchesSearch;
    });
  }, [catalogItems, activeCategory, catalogSearch]);

  // Cart operations
  const handleAddToCart = (product) => {
    setCart((prev) => {
      const existingIndex = prev.findIndex(
        (i) => i.id === product.id && i.service === serviceCategory
      );
      if (existingIndex > -1) {
        const updated = [...prev];
        const item = updated[existingIndex];
        const nextQty = item.qty + 1;
        updated[existingIndex] = {
          ...item,
          qty: nextQty,
          amount: nextQty * item.rate,
        };
        return updated;
      }
      return [
        ...prev,
        {
          id: product.id,
          name: product.name,
          rate: Number(product.price || product.base_price || 20),
          qty: 1,
          amount: Number(product.price || product.base_price || 20),
          service: serviceCategory,
          unit: product.unit || 'piece',
        },
      ];
    });
    showToast?.(`+ Added ${product.name} to cart`);
  };

  const handleUpdateItemQty = (index, delta) => {
    setCart((prev) => {
      const updated = [...prev];
      const item = updated[index];
      const nextQty = item.qty + delta;
      if (nextQty <= 0) {
        return updated.filter((_, i) => i !== index);
      }
      updated[index] = {
        ...item,
        qty: nextQty,
        amount: nextQty * item.rate,
      };
      return updated;
    });
  };

  const handleRemoveItem = (index) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const handleItemServiceChange = (index, newService) => {
    setCart((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], service: newService };
      return updated;
    });
  };

  const handleClearCart = () => {
    if (cart.length === 0) return;
    if (window.confirm('Clear all items from the current cart?')) {
      setCart([]);
      showToast?.('🧹 Cart cleared');
    }
  };

  // Price calculations
  const totalItemsCount = useMemo(() => {
    return cart.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  }, [cart]);

  const subtotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }, [cart]);

  const effectiveTaxExempt = taxExemption || Boolean(selectedCustomer?.tax_exemption);
  const gstAmount = effectiveTaxExempt ? 0 : subtotal * 0.05;
  const discountAmount = discountPercent > 0 ? (subtotal * discountPercent) / 100 : 0;
  const grandTotal = Math.max(0, subtotal + gstAmount - discountAmount);

  // Customer selection
  const handleSelectCustomer = (cust) => {
    setSelectedCustomer(cust);
    setTaxExemption(Boolean(cust.tax_exemption));
    setCustomerSearchQuery('');
    setCustomerResults([]);
    showToast?.(`👤 Selected: ${cust.customer_name}`);
  };

  const handleClearCustomer = () => {
    setSelectedCustomer(null);
    setTaxExemption(false);
  };

  // Hold current order
  const handleHoldOrder = () => {
    if (cart.length === 0) {
      showToast?.('⚠️ Cannot hold an empty cart');
      return;
    }

    const heldItem = {
      id: Date.now().toString(),
      heldAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      cart: [...cart],
      selectedCustomer,
      walkinName,
      walkinPhone,
      walkinAddress,
      serviceCategory,
      intakeType,
      specialNotes,
      subtotal,
      grandTotal,
      totalItemsCount,
    };

    saveHeldOrders([heldItem, ...heldOrders]);
    setCart([]);
    setSelectedCustomer(null);
    setWalkinName('');
    setWalkinPhone('');
    setWalkinAddress('');
    setSpecialNotes('');
    showToast?.('⏸ Current order parked on hold');
  };

  // Restore held order
  const handleRestoreHeld = (item) => {
    setCart(item.cart || []);
    setSelectedCustomer(item.selectedCustomer || null);
    setWalkinName(item.walkinName || '');
    setWalkinPhone(item.walkinPhone || '');
    setWalkinAddress(item.walkinAddress || '');
    setServiceCategory(item.serviceCategory || 'Laundry');
    setIntakeType(item.intakeType || 'Walk-In');
    setSpecialNotes(item.specialNotes || '');

    saveHeldOrders(heldOrders.filter((h) => h.id !== item.id));
    setIsHeldModalOpen(false);
    showToast?.('▶ Resumed held order');
  };

  const handleDeleteHeld = (itemId) => {
    saveHeldOrders(heldOrders.filter((h) => h.id !== itemId));
    showToast?.('🗑 Held order discarded');
  };

  // Reset entire POS register
  const handleResetRegister = () => {
    if (cart.length > 0 && !window.confirm('Reset POS register and discard current cart?')) {
      return;
    }
    setCart([]);
    setSelectedCustomer(null);
    setWalkinName('');
    setWalkinPhone('');
    setWalkinAddress('');
    setSpecialNotes('');
    setDiscountPercent(0);
    setTaxExemption(false);
    setIntakeAttendStaff('');
    setIntakePickupPerson('');
    getNextOrderId().then((num) => num && setNextOrderNum(num));
    showToast?.('✨ POS register ready for next customer');
  };

  // ── Export Orders with Live Audit Trail ──
  const handleExportPOSOrders = (format) => {
    if (!orders || orders.length === 0) {
      showToast?.('No orders available to export.');
      return;
    }

    // Build the full data row for every possible column
    const formatted = orders.map((o) => {
      let tot = Number(o.total_amount) || 0;
      if (tot === 0 && Array.isArray(o.items) && o.items.length > 0) {
        tot = o.items.reduce((s, it) => s + (Number(it.amount) || Number(it.rate || 0) * Number(it.qty || 1)), 0);
      }
      const adv = Number(o.advance_paid) || 0;
      const bal = o.balance_due !== undefined ? Number(o.balance_due) : Math.max(0, tot - adv);
      const pieces = Number(o.total_pieces || o.item_count) || (Array.isArray(o.items) ? o.items.reduce((s, it) => s + (Number(it.qty) || 1), 0) : 1);
      const custAddr = [o.address, o.customer?.address, o.customer?.address_line1].filter(Boolean).join(', ') || '-';
      const orderDateVal = o.created_at ? new Date(o.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : (o.order_date || '-');
      return {
        order_number: o.order_number || (o.id ? `ORD-${o.id}` : 'ORD-00000'),
        customer_name: o.customer_name || o.customer?.customer_name || 'Walk-in Customer',
        mobile_number: o.mobile_number || o.customer?.mobile_number || '-',
        address: custAddr,
        service: o.service_category || o.service_type || 'Wash & Steam Press',
        status: o.order_status || o.status || 'Received',
        pieces,
        total: tot,
        advance: adv,
        balance: bal,
        payment_status: bal <= 0 && tot > 0 ? 'Paid' : adv > 0 ? 'Partial' : tot === 0 ? 'Promo' : 'Unpaid',
        order_date: orderDateVal,
        delivery_date: (o.target_delivery_date || o.delivery_date || '').slice(0, 10) || '-',
        driver: o.assigned_driver || o.assigned_rider || 'Unassigned',
        comments: o.internal_notes || o.comments || o.notes || o.special_instructions || '-',
        pincode: o.pincode || o.customer?.pincode || o.customer?.pin_code || '-',
        email: o.email || o.customer?.email || '-',
        business_name: o.business_name || o.customer?.business_name || '-',
        communication_pref: o.communication_pref || o.customer?.communication_pref || '-',
        dob: o.dob || o.customer?.dob || '-',
        tax_exemption: o.tax_exemption !== undefined ? (o.tax_exemption ? 'Yes' : 'No') : (o.customer?.tax_exemption !== undefined ? (o.customer.tax_exemption ? 'Yes' : 'No') : '-'),
      };
    });

    // Map each visible column ID → export column definition (actions is UI-only, skip)
    const EXPORT_COL_MAP = {
      order_id:          { header: 'Order ID',           key: 'order_number',      width: 28 },
      customer:          { header: 'Customer Name',      key: 'customer_name',     width: 38 },
      address:           { header: 'Address',            key: 'address',           width: 36 },
      services:          { header: 'Service Type',       key: 'service',           width: 32 },
      status:            { header: 'Status',             key: 'status',            width: 22 },
      payment:           { header: `Total (${currencySymbol})`, key: 'total',      width: 22, accessor: (d) => `${currencySymbol}${Number(d.total).toFixed(2)}` },
      order_details:     { header: 'Order Date',         key: 'order_date',        width: 26 },
      pickup_delivery:   { header: 'Delivery Date',      key: 'delivery_date',     width: 26 },
      actions:           null, // UI-only – skip in export
      driver:            { header: 'Driver',             key: 'driver',            width: 28 },
      comments:          { header: 'Comments',           key: 'comments',          width: 36 },
      pincode:           { header: 'PIN Code',           key: 'pincode',           width: 16 },
      email:             { header: 'Email',              key: 'email',             width: 32 },
      business_name:     { header: 'Business Name',      key: 'business_name',     width: 30 },
      communication_pref:{ header: 'Comm. Preference',  key: 'communication_pref',width: 24 },
      dob:               { header: 'Date of Birth',      key: 'dob',               width: 20 },
      tax_exemption:     { header: 'Tax Exemption',      key: 'tax_exemption',     width: 20 },
    };

    // Build columns from currently selected columns (preserves UI order, skips actions)
    const cols = selectedColumns.map((id) => EXPORT_COL_MAP[id]).filter(Boolean);
    // Always include mobile number after customer if customer col is visible (useful context)
    const hasMobile = !cols.find((c) => c.key === 'mobile_number');
    if (hasMobile && selectedColumns.includes('customer')) {
      const custIdx = cols.findIndex((c) => c.key === 'customer_name');
      cols.splice(custIdx + 1, 0, { header: 'Mobile', key: 'mobile_number', width: 26 });
    }

    // PDF uses a width-adjusted subset (max ~8 cols for readability)
    const pdfCols = cols.slice(0, 8);

    const dateStr = new Date().toISOString().slice(0, 10);
    try {
      if (format === 'EXCEL') {
        exportToExcel({
          filename: `Washdoor_POS_Orders_${dateStr}.xlsx`,
          sheetName: 'POS Orders',
          data: formatted,
          columns: cols,
          title: 'POS Orders & Intake Register',
          module: 'POS Orders & Counter',
          tenant: 'Ranipet Store #1',
        });
      } else if (format === 'PDF') {
        exportToPdf({
          filename: `Washdoor_POS_Orders_${dateStr}.pdf`,
          title: 'Washdoor POS Orders Register',
          subtitle: `Counter Intake & Live Order Statuses • Tenant: Ranipet Store #1`,
          data: formatted,
          columns: pdfCols,
          module: 'POS Orders & Counter',
          tenant: 'Ranipet Store #1',
          currencySymbol,
        });
      } else {
        exportToCsv({
          filename: `Washdoor_POS_Orders_${dateStr}.csv`,
          data: formatted,
          columns: cols,
          title: 'POS Orders Register',
          module: 'POS Orders & Counter',
          tenant: 'Ranipet Store #1',
        });
      }
      setIsExportMenuOpen(false);
      showToast?.(`✓ Orders exported (${format}) and audited for Ranipet Store #1!`);
    } catch (e) {
      showToast?.(`❌ Export failed: ${e.message}`);
    }
  };

  // Submit and create order
  const handleBookOrder = async () => {
    if (cart.length === 0) {
      showToast?.('⚠️ Please add at least one garment item to the cart');
      return;
    }

    const customerName = selectedCustomer?.customer_name || walkinName.trim();
    const rawMobile = selectedCustomer?.mobile_number || walkinPhone.trim();
    const cleanMobile = normalizeMobileNumber(rawMobile);

    if (!customerName) {
      showToast?.('⚠️ Please select or enter a Customer Name');
      return;
    }

    if (!cleanMobile || !/^[6-9]\d{9}$/.test(cleanMobile)) {
      showToast?.('⚠️ Please provide a valid 10-digit Indian Mobile Number (starts with 6, 7, 8, or 9)');
      return;
    }

    setIsSubmitting(true);

    const paymentMode = 'Cash';

    const customerPayload = {
      customer_name: customerName,
      mobile_number: cleanMobile,
      address: selectedCustomer?.address || walkinAddress.trim() || 'Counter Walk-In',
      tax_exemption: effectiveTaxExempt,
      service_category: serviceCategory,
      notes: specialNotes,
      item_count: totalItemsCount,
      subtotal: subtotal,
      discount_amount: discountAmount,
      tax_amount: gstAmount,
      total_amount: grandTotal,
      intake_type: intakeType,
      payment_method: paymentMode,
      payment_status: paymentMode === 'Cash' || paymentMode === 'UPI / QR Code' ? 'Paid' : 'Unpaid',
      advance_paid: paymentMode === 'Cash' || paymentMode === 'UPI / QR Code' ? grandTotal : 0,
      attend_staff_name: intakeAttendStaff.trim() || 'Counter Staff',
      assigned_staff: intakeAttendStaff.trim() || 'Counter Staff',
      assigned_pickup_delivery_person: intakePickupPerson.trim(),
      assigned_driver: intakePickupPerson.trim(),
    };

    const existingCustId = selectedCustomer?.customer_id || selectedCustomer?.customerId || selectedCustomer?.id;

    const { data, error } = await createOrderWithCustomer({
      existingCustomerId: existingCustId,
      customerData: customerPayload,
      orderType: intakeType.toLowerCase(),
      orderPreference: serviceCategory,
      orderPreferenceNotes: specialNotes,
      totalAmount: grandTotal,
      items: cart,
    });

    setIsSubmitting(false);

    if (error) {
      showToast?.(`⚠️ ${friendlySupabaseError(error)}`);
      return;
    }

    const finalOrderNum = data?.order_number || nextOrderNum;
    showToast?.(`✅ Order ${finalOrderNum} placed successfully!`);

    const initialStatus = 'Received';

    const createdRecord = {
      id: finalOrderNum,
      order_number: finalOrderNum,
      customer_name: customerName,
      mobile_number: cleanMobile,
      total_amount: grandTotal,
      item_count: totalItemsCount,
      status: initialStatus,
      order_status: initialStatus,
      order_type: intakeType,
      intake_method: intakeType,
      created_at: data?.created_at || new Date().toISOString(),
      attend_staff_name: customerPayload.attend_staff_name,
      assigned_staff: customerPayload.assigned_staff,
      assigned_pickup_delivery_person: customerPayload.assigned_pickup_delivery_person,
      assigned_driver: customerPayload.assigned_driver,
      status_updated_at: data?.created_at || new Date().toISOString(),
      status_updated_by: customerPayload.attend_staff_name,
      items: cart,
      customer: {
        customer_name: customerName,
        mobile_number: cleanMobile,
        address: customerPayload.address,
        tax_exemption: effectiveTaxExempt,
      },
    };

    onOrderCreated?.(createdRecord);
    if (onOpenOrderStatus) {
      onOpenOrderStatus(createdRecord, true);
    }

    handleResetRegister();
    setPosViewMode('orders');
  };

  return (
    <div className="pos-module-container">
      {/* ── Screen Top Header: Orders & POS (Matching Reference Mockup) ── */}
      <div className="pos-screen-header">
        <div className="pos-screen-title-wrap">
          <h1 className="pos-screen-title">{t('pos_orders_pos')}</h1>
          <div className="pos-screen-subtitle">{t('pos_title')}</div>
        </div>

        <div className="pos-screen-actions">
          {/* Top Search Bar */}
          <div className="pos-search-input-wrap">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input
              type="text"
              className="pos-search-input toolbar-search-input"
              placeholder={t('pos_search_placeholder')}
              value={topSearchQuery}
              onChange={(e) => {
                setTopSearchQuery(e.target.value);
                onSearchChange?.(e.target.value);
              }}
            />
            {topSearchQuery && (
              <button
                type="button"
                className="pos-search-clear-btn"
                onClick={() => {
                  setTopSearchQuery('');
                  onSearchChange?.('');
                }}
                title={t('clear_search')}
              >
                ✕
              </button>
            )}
          </div>

          {/* Date Range Dropdown */}
          <div className="pos-filter-dropdown-container">
            <button
              type="button"
              className={`pos-toolbar-btn ${activeTopDropdown === 'date' ? 'active' : ''}`}
              onClick={() => setActiveTopDropdown((prev) => (prev === 'date' ? null : 'date'))}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
              </svg>
              <span className="pos-date-label">{dateFilter === 'All Time' ? t('filter_all_time') : dateFilter}</span>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </button>
            {activeTopDropdown === 'date' && (
              <div className="pos-dropdown-menu">
                <div className="pos-dropdown-header" style={{ fontSize: '11px', padding: '4px 10px 6px', fontWeight: 700, textTransform: 'uppercase' }}>
                  Select Range
                </div>
                {['All Time', 'Today', 'Yesterday', 'Last 7 Days', 'This Month'].map((rng) => (
                  <button
                    key={rng}
                    type="button"
                    className={`pos-dropdown-item ${dateFilter === rng ? 'active' : ''}`}
                    onClick={() => {
                      setDateFilter(rng);
                      setActiveTopDropdown(null);
                    }}
                  >
                    <span>{rng === 'All Time' ? t('filter_all_time') : rng === 'Today' ? t('filter_today') : rng === 'This Month' ? t('filter_this_month') : rng}</span>
                    {dateFilter === rng && <span>✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Create Order Button */}
          <button
            type="button"
            className="pos-create-order-btn"
            id="posCreateOrderBtn"
            onClick={() => {
              if (onCreateOrder) onCreateOrder();
              else {
                handleResetRegister();
                setPosViewMode('intake');
              }
            }}
            title="Create new order (Press N)"
          >
            <span style={{ fontSize: '16px', marginBottom: '2px' }}>＋</span>
            <span className="pos-btn-label-full">{t('pos_create_order')}</span>
            <span className="pos-btn-label-short">Order</span>
            <span className="pos-key-badge">N</span>
          </button>

          {/* Export Orders Dropdown Button */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className="pos-toolbar-btn"
              onClick={() => setIsExportMenuOpen((prev) => !prev)}
              title="Export Orders (Excel, PDF, CSV) with Audit Trail"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: '600' }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="7 10 12 15 17 10"></polyline>
                <line x1="12" y1="15" x2="12" y2="3"></line>
              </svg>
              <span>Export</span>
            </button>
            {isExportMenuOpen && (
              <div
                style={{
                  position: 'absolute',
                  top: '100%',
                  right: 0,
                  marginTop: '6px',
                  background: 'var(--panel-bg, #1e293b)',
                  border: '1px solid var(--border-color, #334155)',
                  borderRadius: '10px',
                  boxShadow: '0 10px 25px rgba(0,0,0,0.4)',
                  padding: '6px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  zIndex: 100,
                  minWidth: '150px',
                }}
              >
                <button
                  type="button"
                  className="dash-export-btn excel"
                  onClick={() => handleExportPOSOrders('EXCEL')}
                  style={{ width: '100%', justifyContent: 'flex-start' }}
                >
                  Excel (.xlsx)
                </button>
                <button
                  type="button"
                  className="dash-export-btn pdf"
                  onClick={() => handleExportPOSOrders('PDF')}
                  style={{ width: '100%', justifyContent: 'flex-start' }}
                >
                  PDF (.pdf)
                </button>
                <button
                  type="button"
                  className="dash-export-btn csv"
                  onClick={() => handleExportPOSOrders('CSV')}
                  style={{ width: '100%', justifyContent: 'flex-start' }}
                >
                  CSV (.csv)
                </button>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* ── Status Filter Pills Row (with Filters & Refresh on right) ── */}
      <div className="pos-status-toolbar-row">
        <div className="pos-status-pills-bar">
          <button
            type="button"
            className={`pos-status-pill ${activeStatusTab === 'All' || activeStatusTab === 'All Orders' ? 'active' : ''}`}
            onClick={() => {
              setActiveStatusTab('All');
              setPosViewMode('orders');
            }}
          >
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#fff', display: 'inline-block' }}></span>
            <span>{t('tab_all')}</span>
            <span className="pos-status-pill-count">{statusCounts.all}</span>
          </button>

          <button
            type="button"
            className={`pos-status-pill ${activeStatusTab === 'Order Received' ? 'active' : ''}`}
            onClick={() => {
              setActiveStatusTab('Order Received');
              setPosViewMode('orders');
            }}
          >
            <span className="pos-status-dot dot-received" style={{ background: '#2563eb' }}></span>
            <span>{t('status_received')}</span>
            <span className="pos-status-pill-count">{statusCounts.received}</span>
          </button>

          <button
            type="button"
            className={`pos-status-pill ${activeStatusTab === 'In Progress' ? 'active' : ''}`}
            onClick={() => {
              setActiveStatusTab('In Progress');
              setPosViewMode('orders');
            }}
          >
            <span className="pos-status-dot dot-progress" style={{ background: '#f59e0b' }}></span>
            <span>{t('status_progress')}</span>
            <span className="pos-status-pill-count">{statusCounts.inProgress}</span>
          </button>

          <button
            type="button"
            className={`pos-status-pill ${activeStatusTab === 'Ready' ? 'active' : ''}`}
            onClick={() => {
              setActiveStatusTab('Ready');
              setPosViewMode('orders');
            }}
          >
            <span className="pos-status-dot dot-ready" style={{ background: '#10b981' }}></span>
            <span>{t('status_ready')}</span>
            <span className="pos-status-pill-count">{statusCounts.ready}</span>
          </button>

          <button
            type="button"
            className={`pos-status-pill ${activeStatusTab === 'Delivered' ? 'active' : ''}`}
            onClick={() => {
              setActiveStatusTab('Delivered');
              setPosViewMode('orders');
            }}
          >
            <span className="pos-status-dot dot-delivered" style={{ background: '#0284c7' }}></span>
            <span>{t('status_delivered')}</span>
            <span className="pos-status-pill-count">{statusCounts.delivered}</span>
          </button>

          <button
            type="button"
            className={`pos-status-pill ${activeStatusTab === 'Cancelled' ? 'active' : ''}`}
            onClick={() => {
              setActiveStatusTab('Cancelled');
              setPosViewMode('orders');
            }}
          >
            <span className="pos-status-dot dot-cancelled" style={{ background: '#ef4444' }}></span>
            <span>{t('status_cancelled')}</span>
            <span className="pos-status-pill-count">{statusCounts.cancelled}</span>
          </button>
        </div>

        <div className="pos-status-actions-bar" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {/* Column Category Dropdown */}
          <div className="pos-column-dropdown-container" style={{ position: 'relative' }}>
            <button
              type="button"
              className={`pos-toolbar-btn ${activeTopDropdown === 'columns' ? 'active' : ''}`}
              onClick={() => setActiveTopDropdown((prev) => (prev === 'columns' ? null : 'columns'))}
              style={{
                background: activeTopDropdown === 'columns' ? '#eff6ff' : '#fff',
                border: `1.5px solid ${activeTopDropdown === 'columns' ? '#93c5fd' : '#cbd5e1'}`,
                borderRadius: '10px',
                padding: '7px 14px',
                color: activeTopDropdown === 'columns' ? '#1d4ed8' : '#334155',
                fontWeight: 600,
                fontSize: '12.5px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                cursor: 'pointer',
                boxShadow: '0 1px 3px rgba(15,23,42,0.06)',
                transition: 'all 0.14s ease',
              }}
              title="Configure visible columns"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <line x1="9" y1="3" x2="9" y2="21" />
                <line x1="15" y1="3" x2="15" y2="21" />
              </svg>
              <span>Columns</span>
              {selectedColumns.length !== ALL_COLUMN_IDS.length && (
                <span style={{ background: '#2563eb', color: '#fff', borderRadius: '20px', fontSize: '10px', fontWeight: 700, padding: '1px 7px', lineHeight: 1.5 }}>
                  {selectedColumns.length}
                </span>
              )}
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"
                style={{ transform: activeTopDropdown === 'columns' ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.18s ease' }}>
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </button>

            {activeTopDropdown === 'columns' && (
              <div className="pos-column-popover-menu" onClick={(e) => e.stopPropagation()}>
                {/* Header */}
                <div className="pos-column-popover-header">
                  <div className="pos-column-popover-title">
                    <span className="pos-column-popover-title-main">Manage Columns</span>
                    <span className="pos-column-popover-title-sub">Choose which columns to display</span>
                  </div>
                  <div className="pos-column-header-right">
                    <span className="pos-column-count-pill">{selectedColumns.length}/{ALL_COLUMN_IDS.length}</span>
                    <button
                      type="button"
                      className="pos-column-select-all-btn"
                      onClick={handleSelectAllColumns}
                    >
                      {selectedColumns.length === ALL_COLUMN_IDS.length ? 'Clear' : 'All'}
                    </button>
                  </div>
                </div>

                {/* Default columns section */}
                <div className="pos-column-list-scroll">
                  <div className="pos-column-section-label">Default Columns</div>
                  {ORDER_COLUMNS.filter(col => col.default).map((col) => {
                    const isRequired = col.required || REQUIRED_COLUMN_IDS.includes(col.id);
                    const isChecked = isRequired || selectedColumns.includes(col.id);
                    return (
                      <label
                        key={col.id}
                        className={`pos-column-checkbox-item ${isChecked ? 'is-checked' : ''} ${isRequired ? 'is-fixed-item' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isRequired) {
                            showToast?.(`ℹ️ ${col.label} is a permanent column and cannot be hidden`);
                          } else {
                            handleToggleColumn(col.id);
                          }
                        }}
                        title={isRequired ? `${col.label} is a permanent column (cannot be hidden)` : `Toggle ${col.label}`}
                      >
                        <div className="pos-column-item-left">
                          <div
                            className={`pos-col-custom-check ${isChecked ? 'checked' : ''} ${isRequired ? 'is-fixed' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isRequired) {
                                showToast?.(`ℹ️ ${col.label} is a permanent column and cannot be hidden`);
                              } else {
                                handleToggleColumn(col.id);
                              }
                            }}
                          >
                            {isChecked && (
                              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            )}
                          </div>
                          <span className="pos-column-item-label">{col.label}</span>
                        </div>
                        <div className="pos-column-item-right">
                          {isRequired ? (
                            <span className="pos-column-required-badge" title="Permanent required column">
                              <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                              </svg>
                              Required
                            </span>
                          ) : (
                            <span className="pos-column-default-badge">Default</span>
                          )}
                        </div>
                      </label>
                    );
                  })}

                  <div className="pos-column-section-label" style={{ marginTop: '6px' }}>Additional Columns</div>
                  {ORDER_COLUMNS.filter(col => !col.default).map((col) => {
                    const isChecked = selectedColumns.includes(col.id);
                    return (
                      <label
                        key={col.id}
                        className={`pos-column-checkbox-item ${isChecked ? 'is-checked' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleColumn(col.id);
                        }}
                        title={`Toggle ${col.label}`}
                      >
                        <div className="pos-column-item-left">
                          <div className={`pos-col-custom-check ${isChecked ? 'checked' : ''}`}>
                            {isChecked && (
                              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            )}
                          </div>
                          <span className="pos-column-item-label">{col.label}</span>
                        </div>
                      </label>
                    );
                  })}
                </div>

                {/* Footer */}
                <div className="pos-column-popover-footer">
                  <button
                    type="button"
                    className="pos-column-btn-reset"
                    onClick={handleResetDefaultColumns}
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                      <path d="M3 3v5h5" />
                    </svg>
                    Reset
                  </button>
                  <button
                    type="button"
                    className="pos-column-btn-apply"
                    onClick={() => {
                      setActiveTopDropdown(null);
                      showToast?.(`✓ Showing ${selectedColumns.length} columns`);
                    }}
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    Apply Columns
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Filters Dropdown */}
          <div className="pos-filter-dropdown-container">
            <button
              type="button"
              className={`pos-toolbar-btn ${activeTopDropdown === 'filters' ? 'active' : ''}`}
              onClick={() => setActiveTopDropdown((prev) => (prev === 'filters' ? null : 'filters'))}
              style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '8px 14px', color: '#334155', fontWeight: 600, fontSize: '12.5px' }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>
              </svg>
              <span>Filters</span>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </button>
            {activeTopDropdown === 'filters' && (
              <div className="pos-dropdown-menu">
                <div className="pos-dropdown-header" style={{ fontSize: '11px', padding: '4px 10px 6px', fontWeight: 700, textTransform: 'uppercase' }}>
                  Service Category
                </div>
                {['All Services', 'Normal Wash', 'Wash & Steam Press', 'Wash & Fold', 'Dry Cleaning', 'Heavy Linens & Quilts', 'Express 24H Service'].map((srv) => (
                  <button
                    key={srv}
                    type="button"
                    className={`pos-dropdown-item ${serviceFilter === srv ? 'active' : ''}`}
                    onClick={() => {
                      setServiceFilter(srv);
                      setActiveTopDropdown(null);
                    }}
                  >
                    <span>{srv}</span>
                    {serviceFilter === srv && <span>✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Refresh Button */}
          <button
            type="button"
            className="pos-toolbar-icon-btn"
            disabled={loadingOrders}
            onClick={() => {
              onRefreshOrders?.();
              showToast?.('↻ Syncing orders...');
            }}
            title="Reload records"
            style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '8px 10px' }}
          >
            <svg
              className={loadingOrders ? 'sync-spinner' : ''}
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="23 4 23 10 17 10"></polyline>
              <polyline points="1 20 1 14 7 14"></polyline>
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
            </svg>
          </button>
        </div>
      </div>

      {/* Hidden / Commented Out as requested:
      <div className="pos-workstation-bar">
        <div className="pos-view-switch-tabs">
          <button
            type="button"
            className={`pos-view-switch-btn ${posViewMode === 'orders' ? 'active' : ''}`}
            onClick={() => setPosViewMode('orders')}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="8" y1="6" x2="21" y2="6"></line>
              <line x1="8" y1="12" x2="21" y2="12"></line>
              <line x1="8" y1="18" x2="21" y2="18"></line>
              <line x1="3" y1="6" x2="3.01" y2="6"></line>
              <line x1="3" y1="12" x2="3.01" y2="12"></line>
              <line x1="3" y1="18" x2="3.01" y2="18"></line>
            </svg>
            <span>Orders List ({filteredOrders.length})</span>
          </button>

          <button
            type="button"
            className={`pos-view-switch-btn ${posViewMode === 'intake' ? 'active' : ''}`}
            onClick={() => setPosViewMode('intake')}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="9" cy="21" r="1"></circle>
              <circle cx="20" cy="21" r="1"></circle>
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
            </svg>
            <span>Counter Intake Register</span>
            <span className="pos-next-ticket-tag">{nextOrderNum}</span>
          </button>
        </div>

        <div className="pos-status-actions-bar" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {posViewMode === 'orders' && (
            <div className="pos-layout-toggle-group">
              <button
                type="button"
                className={`pos-layout-btn ${orderDisplayLayout === 'table' ? 'active' : ''}`}
                onClick={() => setOrderDisplayLayout('table')}
                title="Table View"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                  <line x1="3" y1="9" x2="21" y2="9"></line>
                  <line x1="3" y1="15" x2="21" y2="15"></line>
                  <line x1="9" y1="3" x2="9" y2="21"></line>
                </svg>
                <span>Table</span>
              </button>
              <button
                type="button"
                className={`pos-layout-btn ${orderDisplayLayout === 'cards' ? 'active' : ''}`}
                onClick={() => setOrderDisplayLayout('cards')}
                title="Detailed Cards View"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <rect x="3" y="3" width="7" height="7"></rect>
                  <rect x="14" y="3" width="7" height="7"></rect>
                  <rect x="14" y="14" width="7" height="7"></rect>
                  <rect x="3" y="14" width="7" height="7"></rect>
                </svg>
                <span>Cards</span>
              </button>
            </div>
          )}

          <button
            type="button"
            className={`pos-action-btn ${heldOrders.length > 0 ? 'active' : ''}`}
            onClick={() => setIsHeldModalOpen(true)}
            title="View Parked / Held Orders"
          >
            <span>⏸</span> Held Orders ({heldOrders.length})
          </button>

          <button
            type="button"
            className="pos-action-btn"
            onClick={() => {
              handleResetRegister();
              setPosViewMode('intake');
            }}
            title="Clear and reset register for next customer"
          >
            <span>🧹</span> New Order / Reset
          </button>
        </div>
      </div>
      */}

      {posViewMode === 'orders' ? (
        <div className="pos-orders-view-wrap">
          {loadingOrders && filteredOrders.length === 0 ? (
            <div className="pos-orders-loading-wrap" style={{ width: '100%' }}>
              <div className="pos-orders-loading" style={{ padding: '24px 20px', marginBottom: '14px' }}>
                <div className="sync-spinner" style={{ width: '26px', height: '26px' }}></div>
                <p style={{ margin: 0, fontSize: '13.5px' }}>Loading live orders…</p>
              </div>
              <div className="pos-orders-cards-list">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="skeleton-order-card" style={{ padding: '16px 20px', borderRadius: '14px' }}>
                    <div className="skeleton-avatar skeleton-shimmer"></div>
                    <div className="skeleton-info-wrap" style={{ flex: 1 }}>
                      <div className="skeleton-bar skeleton-bar-name skeleton-shimmer"></div>
                      <div className="skeleton-bar skeleton-bar-pill skeleton-shimmer"></div>
                      <div className="skeleton-bar skeleton-bar-phone skeleton-shimmer"></div>
                    </div>
                    <div className="skeleton-btn skeleton-shimmer" style={{ width: '80px', height: '32px' }}></div>
                  </div>
                ))}
              </div>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="pos-orders-empty-state">
              <div className="pos-empty-icon-wrap">
                <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#7668ff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path>
                  <line x1="3" y1="6" x2="21" y2="6"></line>
                  <path d="M16 10a4 4 0 0 1-8 0"></path>
                </svg>
              </div>
              <h3 className="pos-empty-title">
                No {activeStatusTab !== 'All' ? activeStatusTab : ''} orders found
              </h3>
              <p className="pos-empty-sub">
                {topSearchQuery
                  ? `No orders matching "${topSearchQuery}" were found.`
                  : activeStatusTab !== 'All'
                  ? `There are currently 0 orders under the "${activeStatusTab}" status.`
                  : 'Start taking orders to see customer items, bills, and workflow status here.'}
              </p>
            </div>
          ) : (
            <>
              {loadingOrders && (
                <div className="syncing-banner" style={{ margin: '0 0 10px 0', alignSelf: 'flex-start' }}>
                  <span className="sync-spinner"></span>
                  <span>Syncing latest orders with Supabase…</span>
                </div>
              )}
              {orderDisplayLayout === 'cards' ? (
                <>
                  <div className="pos-orders-cards-list">
                    {paginatedOrders.map((ord) => (
                      <OrderReviewCard
                        key={ord.id || ord.order_number}
                        order={ord}
                        isExpanded={expandedOrderId === (ord.id || ord.order_number)}
                        onToggleExpand={() => {
                          const key = ord.id || ord.order_number;
                          setExpandedOrderId((prev) => (prev === key ? null : key));
                        }}
                        onEdit={(orderToEdit) => onEditOrder?.(orderToEdit)}
                        onOpenStatus={(orderStatus) => onOpenOrderStatus?.(orderStatus, false)}
                        onOpenBill={() => showToast?.('bill viewed!')}
                        showToast={showToast}
                        currencySymbol={currencySymbol}
                      />
                    ))}
                  </div>
                  {/* ── Cards View Pagination Bar ── */}
                  <div className="pagination-bar pos-cards-pagination-bar" role="navigation" aria-label="Orders cards pagination">
                    <div className="pagination-size-wrap">
                      <span className="pagination-size-label">Rows per page:</span>
                      <select
                        className="pagination-size-select"
                        value={ordersPageSizeKey}
                        onChange={(e) => { setOrdersPageSizeKey(e.target.value); setOrdersPage(1); }}
                        aria-label="Rows per page"
                      >
                        <option value="5">5</option>
                        <option value="10">10</option>
                        <option value="20">20</option>
                        <option value="50">50</option>
                        <option value="all">All</option>
                      </select>
                    </div>
                    <span className="pagination-range">
                      {filteredOrders.length === 0 ? 0 : ((ordersPage - 1) * ORDERS_PER_PAGE) + 1}–{Math.min(ordersPage * ORDERS_PER_PAGE, filteredOrders.length)} of {filteredOrders.length}
                    </span>
                    <div className="pagination-controls">
                      <button
                        type="button"
                        className="pagination-icon-btn"
                        onClick={() => setOrdersPage(1)}
                        disabled={ordersPage <= 1}
                        title="First page"
                        aria-label="First page"
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.41 16.59 13.82 12l4.59-4.59L17 6l-6 6 6 6zM6 6h2v12H6z" /></svg>
                      </button>
                      <button
                        type="button"
                        className="pagination-icon-btn"
                        onClick={() => setOrdersPage(p => Math.max(1, p - 1))}
                        disabled={ordersPage <= 1}
                        title="Previous page"
                        aria-label="Previous page"
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.41 16.59 10.83 12l4.58-4.59L14 6l-6 6 6 6z" /></svg>
                      </button>
                      <button
                        type="button"
                        className="pagination-icon-btn"
                        onClick={() => setOrdersPage(p => Math.min(ordersTotalPages, p + 1))}
                        disabled={ordersPage >= ordersTotalPages}
                        title="Next page"
                        aria-label="Next page"
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z" /></svg>
                      </button>
                      <button
                        type="button"
                        className="pagination-icon-btn"
                        onClick={() => setOrdersPage(ordersTotalPages)}
                        disabled={ordersPage >= ordersTotalPages}
                        title="Last page"
                        aria-label="Last page"
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.59 7.41 10.18 12l-4.59 4.59L7 18l6-6-6-6zM16 6h2v12h-2z" /></svg>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div
                  className={`pos-orders-table-card ${editingOrderRecord ? 'has-active-edit' : ''}`}
                  style={tableViewportWidth ? { '--table-viewport-width': `${tableViewportWidth}px` } : undefined}
                >
                  {(() => {
                    const visibleColumns = ORDER_COLUMNS.filter((col) => selectedColumns.includes(col.id));
                    const hasCustomColWidths = Object.keys(columnWidths).length > 0;
                    const totalResizedTableWidth = hasCustomColWidths
                      ? visibleColumns.reduce(
                          (sum, col) => sum + (columnWidths[col.id] || parseInt(col.minWidth, 10) || 150),
                          0
                        )
                      : undefined;
                    return (
                  <div
                    className={`pos-orders-table-scroll ${resizingColId ? 'is-col-resizing' : ''}`}
                    ref={tableScrollRef}
                  >
                    <table
                      className={`pos-orders-table ${hasCustomColWidths ? 'is-resized' : ''}`}
                      style={hasCustomColWidths ? { width: `${totalResizedTableWidth}px`, minWidth: '100%' } : undefined}
                    >
                      {hasCustomColWidths && (
                        <colgroup>
                          {visibleColumns.map((col) => (
                            <col
                              key={col.id}
                              style={{ width: `${columnWidths[col.id] || parseInt(col.minWidth, 10) || 150}px` }}
                            />
                          ))}
                        </colgroup>
                      )}
                    <thead>
                      <tr>
                        {visibleColumns.map((col) => {
                          const customW = hasCustomColWidths
                            ? (columnWidths[col.id] || parseInt(col.minWidth, 10) || 150)
                            : undefined;
                          const thStyle = {
                            ...(col.id === 'actions' ? { textAlign: 'right', paddingRight: '20px' } : {}),
                            ...(customW ? { width: `${customW}px`, minWidth: `${customW}px` } : {}),
                          };
                          return (
                            <th
                              key={col.id}
                              data-col-id={col.id}
                              scope="col"
                              className={`col-${col.id}`}
                              style={Object.keys(thStyle).length > 0 ? thStyle : undefined}
                            >
                              <span className="pos-th-label">
                                {col.id === 'order_id' ? t('th_order_id', col.label) :
                                 col.id === 'customer' ? t('th_customer', col.label) :
                                 col.id === 'address' ? t('address_label', col.label) :
                                 col.id === 'services' ? t('th_services', col.label) :
                                 col.id === 'weight' ? t('th_weight', col.label) :
                                 col.id === 'status' ? t('th_status_details', 'Order Details') :
                                 col.id === 'payment' ? t('th_payment', col.label) :
                                 col.id === 'gst' ? t('th_gst', col.label) :
                                 col.id === 'order_details' ? t('th_change_status', 'Change Status') :
                                 col.id === 'customer_msg' ? t('th_customer_msg', col.label) :
                                 col.id === 'pickup_delivery' ? t('th_pickup_delivery', col.label) :
                                 col.id === 'actions' ? t('th_actions', col.label) :
                                 col.label}
                              </span>
                              <span
                                className={`pos-col-resizer ${resizingColId === col.id ? 'is-resizing' : ''}`}
                                onMouseDown={(e) => handleColResizeStart(e, col.id)}
                                onTouchStart={(e) => handleColResizeStart(e, col.id)}
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  handleResetSingleColumnWidth(col.id);
                                }}
                                onClick={(e) => e.stopPropagation()}
                                title="Drag to resize column • Double-click to reset"
                                role="separator"
                                aria-orientation="vertical"
                                aria-label={`Resize ${col.label} column`}
                              />
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedOrders.map((ord) => {
                        const custName = ord.customer_name || ord.customer?.customer_name || 'Walk-in Customer';
                        const phone = ord.formatted_mobile || formatPhoneDisplay(ord.mobile_number || ord.customer?.mobile_number) || '—';
                        const orderNum = ord.order_number || ord.order_id || ord.work_number || (ord.id ? String(ord.id) : '—');
                        const custAddress = ord.address || ord.delivery_address || ord.customer?.address || ord.customer?.streetArea || 'Counter Walk-In';
                        const items = ord.customer_history?.items || ord.items || [];
                        const itemCount = Array.isArray(items) && items.length > 0
                          ? items.reduce((acc, it) => acc + (Number(it.qty) || 1), 0)
                          : (ord.item_count || 1);
                        const srv = ord.service_category || ord.service_type || ord.preference || 'Normal Wash';
                        const workStatus = normalizeOrderStatus(ord.order_status || ord.status || 'Received');

                        // Determine if order is On-Call or Walk-In
                        const orderTypeLower = (ord.order_type || '').toLowerCase();
                        const isOnCall = orderTypeLower.includes('call') || orderTypeLower.includes('phone') || orderTypeLower.includes('pickup') || orderTypeLower.includes('delivery');
                        const orderTypeBadgeText = isOnCall ? 'On-Call' : 'Walk-In';
                        const isPickupAssigned = Boolean(
                          ord.assigned_for_pickup ||
                          ord.pickup_status === 'Assigned for Pickup' ||
                          ord.assigned_driver
                        );

                        // Services Allocated list: empty when no items or services allocated
                        const servicesAllocated = (Array.isArray(ord.services_allocated) && ord.services_allocated.length > 0)
                          ? ord.services_allocated.map((s, sIdx) => {
                              const matchedItem = Array.isArray(items) ? items[sIdx] : null;
                              const resolvedSvc = s.serviceType || s.service || matchedItem?.serviceType || matchedItem?.service || '';
                              return {
                                ...s,
                                serviceType: resolvedSvc,
                                service: resolvedSvc,
                              };
                            })
                          : (Array.isArray(items) && items.length > 0
                              ? items.map((it) => {
                                  const resolvedSvc = it.serviceType || it.service || '';
                                  return {
                                    name: it.name || it.item_name || it.service || srv,
                                    count: Number(it.qty || it.quantity) || 1,
                                    serviceType: resolvedSvc,
                                    service: resolvedSvc,
                                    icon: it.icon || getServiceItemIcon(it),
                                  };
                                })
                              : []);

                        // Status colors & style (Only Received, In Progress, Ready, Delivered, Cancelled)
                        let statusColor = '#1d4ed8';
                        let statusDotColor = '#2563eb';
                        let accentColor = ord.accent_color || '#2563eb';

                        if (workStatus === 'In Progress') {
                          statusColor = '#b45309';
                          statusDotColor = '#f59e0b';
                          accentColor = ord.accent_color || '#f59e0b';
                        } else if (workStatus === 'Ready') {
                          statusColor = '#15803d';
                          statusDotColor = '#10b981';
                          accentColor = ord.accent_color || '#10b981';
                        } else if (workStatus === 'Delivered') {
                          statusColor = '#0369a1';
                          statusDotColor = '#0284c7';
                          accentColor = ord.accent_color || '#0284c7';
                        } else if (workStatus === 'Cancelled') {
                          statusColor = '#b91c1c';
                          statusDotColor = '#ef4444';
                          accentColor = ord.accent_color || '#ef4444';
                        }

                        // Order capture date & details
                        const capturedDateStr = ord.captured_date || (ord.created_at ? new Date(ord.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '28 Oct 2026');
                        const capturedTimeStr = ord.captured_time || (ord.created_at ? new Date(ord.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '10:15 AM');
                        const orderCapturedStr = ord.order_captured || `${capturedDateStr}, ${capturedTimeStr}`;
                        const orderTypeStr = ord.order_type || 'Walk-in';
                        const _expectedDeliveryStr = ord.expected_delivery || (ord.target_delivery_date ? new Date(ord.target_delivery_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '30 Oct 2026, 05:00 PM');
                        const _pickupDeliveryStr = ord.pickup_delivery || '--------';

                        // Avatar palette for customer graphical badges
                        const avatarPalette = [
                          { bg: '#dbeafe', color: '#1d4ed8' }, // Blue
                          { bg: '#ffedd5', color: '#ea580c' }, // Orange
                          { bg: '#f3e8ff', color: '#9333ea' }, // Purple
                          { bg: '#dcfce7', color: '#16a34a' }, // Green
                          { bg: '#e0f2fe', color: '#0284c7' }, // Sky
                          { bg: '#fce7f3', color: '#db2777' }, // Pink
                        ];
                        const charCodeSum = (ord.id || ord.order_number || custName).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
                        const avatarTheme = avatarPalette[Math.abs(charCodeSum) % avatarPalette.length];

                        const _isDeliveryType = orderTypeStr.toLowerCase().includes('home') || orderTypeStr.toLowerCase().includes('delivery');
                        const isEditingThisOrder = Boolean(
                          editingOrderRecord &&
                          (editingOrderRecord.id === ord.id || editingOrderRecord.order_number === ord.order_number)
                        );
                        const _isOrderReady = normalizeOrderStatus(ord.order_status || ord.status) === 'Ready';
                        const isFactoryOrder = Boolean(
                          ord.routing_type === 'factory' ||
                          (ord.routing_type !== 'in_store' && (
                            (ord.factory_outlet && !ord.factory_outlet.includes('In-Store') && !ord.factory_outlet.includes('Counter')) ||
                            ord.factory_manifest_no ||
                            (Array.isArray(ord.services_allocated) && ord.services_allocated.some(s => {
                              const sName = (typeof s === 'string' ? s : s?.name || '').toLowerCase();
                              return sName.includes('dry') || sName.includes('silk') || sName.includes('factory');
                            })) ||
                            (ord.items && ord.items.some(it => {
                              const itName = (it.name || '').toLowerCase();
                              const itSvc = (it.service || '').toLowerCase();
                              return itSvc.includes('dry') || itName.includes('saree') || itName.includes('suit') || itName.includes('coat');
                            }))
                          ))
                        );

                        return (
                          <React.Fragment key={ord.id || ord.order_number}>
                            <tr
                              className={`pos-order-row ${isEditingThisOrder ? 'pos-order-row-editing' : ''}`}
                              style={isEditingThisOrder ? { background: '#f8fafc' } : {}}
                            >
                            {/* 1. Order ID Column (Expand Chevron + Prominent ID, Walk-In/On-Call Badge + Factory/In-Store Badge) */}
                            {isColVisible('order_id') && (
                              <td className="col-order_id" style={{ borderLeft: isEditingThisOrder ? '4px solid #2563eb' : `4px solid ${accentColor}`, paddingLeft: '10px', verticalAlign: 'top', paddingTop: '14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <button
                                    type="button"
                                    className={`pos-row-expand-btn ${isEditingThisOrder ? 'expanded' : ''}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenEditModal(ord);
                                    }}
                                    aria-expanded={isEditingThisOrder}
                                    title={isEditingThisOrder ? `Collapse Inline Edit (${orderNum})` : `Expand Inline Edit (${orderNum})`}
                                    aria-label={isEditingThisOrder ? 'Collapse order edit' : 'Expand order edit'}
                                  >
                                    <svg
                                      width="13"
                                      height="13"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      style={{
                                        transform: isEditingThisOrder ? 'rotate(90deg)' : 'rotate(0deg)',
                                        transition: 'transform 0.18s ease',
                                      }}
                                    >
                                      <polyline points="9 18 15 12 9 6" />
                                    </svg>
                                  </button>
                                  <div className="pos-ticket-cell" style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                  <span
                                    className="pos-ticket-num"
                                    onClick={() => setViewOrderTarget(ord)}
                                    title={`Quick View Order ${orderNum}`}
                                    style={{ cursor: 'pointer', fontWeight: 800, fontSize: '15px', color: '#1d4ed8' }}
                                  >
                                    {orderNum}
                                  </span>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                                    <div style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      padding: '2px 7px',
                                      borderRadius: '5px',
                                      fontSize: '11px',
                                      fontWeight: 650,
                                      width: 'fit-content',
                                      background: '#eff6ff',
                                      color: '#2563eb',
                                      border: '1px solid #dbeafe',
                                      whiteSpace: 'nowrap'
                                    }}>
                                      {isOnCall ? (
                                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                                        </svg>
                                      ) : (
                                        <span style={{ fontSize: '11px', lineHeight: 1 }}>＋</span>
                                      )}
                                      <span>{orderTypeBadgeText}</span>
                                    </div>
                                    {isFactoryOrder ? (
                                      <span
                                        title={`Factory Order • Manifest: ${ord.factory_manifest_no || 'MF-' + orderNum.replace(/\D/g, '').padStart(5, '0')}`}
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '3px',
                                          padding: '2px 6px',
                                          borderRadius: '5px',
                                          fontSize: '10.5px',
                                          fontWeight: 700,
                                          background: '#f5f3ff',
                                          color: '#6d28d9',
                                          border: '1px solid #ddd6fe',
                                          whiteSpace: 'nowrap'
                                        }}
                                      >
                                        <span>🏭 Factory</span>
                                      </span>
                                    ) : (
                                      <span
                                        title="In-Store Processing (Counter / Workshop)"
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '3px',
                                          padding: '2px 6px',
                                          borderRadius: '5px',
                                          fontSize: '10.5px',
                                          fontWeight: 700,
                                          background: '#f0fdf4',
                                          color: '#15803d',
                                          border: '1px solid #bbf7d0',
                                          whiteSpace: 'nowrap'
                                        }}
                                      >
                                        <span>🏪 In-Store</span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                                </div>
                              </td>
                            )}

                            {/* 2. Customer (Avatar Circle, Name & Number) */}
                            {isColVisible('customer') && (
                              <td className="col-customer" style={{ verticalAlign: 'top', paddingTop: '14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <div style={{
                                    width: '34px',
                                    height: '34px',
                                    borderRadius: '50%',
                                    background: avatarTheme.bg,
                                    color: avatarTheme.color,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontWeight: 700,
                                    fontSize: '13.5px',
                                    flexShrink: 0,
                                    boxShadow: '0 1px 3px rgba(0,0,0,0.06)'
                                  }}>
                                    {custName.charAt(0).toUpperCase() || 'C'}
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0, whiteSpace: 'nowrap' }}>
                                    <div
                                      className="pos-cust-name"
                                      style={{ fontWeight: 750, color: 'inherit', fontSize: '13.5px', whiteSpace: 'nowrap', lineHeight: 1.3 }}
                                      title={custName}
                                    >
                                      {custName}
                                    </div>
                                    <div
                                      className="pos-cust-phone"
                                      style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: '#475569', whiteSpace: 'nowrap', lineHeight: 1.3 }}
                                    >
                                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>
                                      </svg>
                                      <span dir="ltr" style={{ unicodeBidi: 'isolate', whiteSpace: 'nowrap' }}>{phone}</span>
                                    </div>
                                  </div>
                                </div>
                              </td>
                            )}

                            {/* 3. Address (Red Map Pin & Text) */}
                            {isColVisible('address') && (
                              <td className="col-address" style={{ minWidth: '240px', maxWidth: '320px', verticalAlign: 'top', paddingTop: '14px' }}>
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', lineHeight: 1.35, minWidth: '190px' }}>
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="#ef4444" stroke="#dc2626" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: '2px' }}>
                                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                                    <circle cx="12" cy="10" r="3" fill="#ffffff"></circle>
                                  </svg>
                                  <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                                    <span style={{ fontWeight: 650, color: '#1e293b', fontSize: '13px', wordBreak: 'normal', overflowWrap: 'break-word' }}>
                                      {custAddress.split(',')[0]?.trim() || custAddress}
                                    </span>
                                    {custAddress.includes(',') && (
                                      <span style={{ fontSize: '11.5px', color: '#64748b', marginTop: '1px', wordBreak: 'normal', overflowWrap: 'break-word' }}>
                                        {custAddress.split(',').slice(1).join(',').trim()}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>
                            )}

                            {/* 4. Services Allocated (Neat badges or Assign Pickup button for On-Call) */}
                            {isColVisible('services') && (
                              <td className="col-services" style={{ verticalAlign: 'top', paddingTop: '14px' }}>
                                {servicesAllocated.length === 0 ? (
                                  isOnCall && !isPickupAssigned ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setAssignDriverTarget(ord);
                                      }}
                                      title={`Assign Pickup for ${orderNum}`}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '8px',
                                        padding: '7px 16px',
                                        borderRadius: '8px',
                                        border: '1.5px solid #60a5fa',
                                        background: '#ffffff',
                                        color: '#2563eb',
                                        fontSize: '12px',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        boxShadow: '0 1px 2px rgba(37,99,235,0.06)',
                                        transition: 'all 0.15s ease',
                                        whiteSpace: 'nowrap'
                                      }}
                                    >
                                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                        <rect x="1" y="3" width="15" height="13"></rect>
                                        <polygon points="16 8 20 8 23 11 23 16 16 16 8"></polygon>
                                        <circle cx="5.5" cy="18.5" r="2.5"></circle>
                                        <circle cx="18.5" cy="18.5" r="2.5"></circle>
                                      </svg>
                                      <span>Assign Pickup</span>
                                    </button>
                                  ) : (
                                    <span style={{ fontSize: '12px', color: '#64748b', fontStyle: 'italic', display: 'inline-block', paddingTop: '4px' }}>
                                      No services allocated
                                    </span>
                                  )
                                ) : (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', width: 'fit-content' }}>
                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', flexWrap: 'nowrap' }}>
                                      {/* 1. First service name with quantity badge */}
                                      {(() => {
                                        const srvItem = servicesAllocated[0];
                                        const orderKey = ord.id ? String(ord.id) : (ord.order_number || '');
                                        const resolvedTotalPieces = Math.max(
                                          itemCount,
                                          servicesAllocated.reduce((sum, s) => sum + (Number(s.count || s.qty || 1)), 0)
                                        );
                                        return (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleToggleServicesPopover(e, ord, servicesAllocated, resolvedTotalPieces, orderKey);
                                            }}
                                            title="Click to view service & garment details"
                                            style={{
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: '5px',
                                              background: '#f8fafc',
                                              border: '1px solid #e2e8f0',
                                              borderRadius: '6px',
                                              padding: '2.5px 7px',
                                              fontSize: '12px',
                                              color: '#1e293b',
                                              whiteSpace: 'nowrap',
                                              lineHeight: 1.25,
                                              maxWidth: '135px',
                                              boxSizing: 'border-box',
                                              cursor: 'pointer',
                                            }}
                                          >
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                              <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                                                <ClothIllustration itemName={srvItem.name} size={18} />
                                              </span>
                                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={srvItem.name}>{srvItem.name}</span>
                                            </span>
                                            <span style={{ fontWeight: 700, color: '#2563eb', background: '#dbeafe', padding: '1px 5px', borderRadius: '4px', fontSize: '11px', lineHeight: 1.2, flexShrink: 0 }}>
                                              ×{srvItem.count}
                                            </span>
                                          </button>
                                        );
                                      })()}

                                      {/* 2. Compact +N More badge beside the first service if additional services exist */}
                                      {servicesAllocated.length > 1 && (() => {
                                        const orderKey = ord.id ? String(ord.id) : (ord.order_number || '');
                                        const isServicesPopoverOpen = activeServicesPopover?.orderKey === orderKey;
                                        const resolvedTotalPieces = Math.max(
                                          itemCount,
                                          servicesAllocated.reduce((sum, s) => sum + (Number(s.count || s.qty || 1)), 0)
                                        );
                                        return (
                                          <button
                                            type="button"
                                            className={`pos-services-more-btn ${isServicesPopoverOpen ? 'active' : ''}`}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleToggleServicesPopover(e, ord, servicesAllocated, resolvedTotalPieces, orderKey);
                                            }}
                                            aria-expanded={isServicesPopoverOpen}
                                            title={isServicesPopoverOpen ? 'Show less services' : `Show ${servicesAllocated.length - 1} more services`}
                                            style={{ padding: '2px 7px', fontSize: '11px', fontWeight: 700 }}
                                          >
                                            <span>{isServicesPopoverOpen ? 'Show less' : `+${servicesAllocated.length - 1} More`}</span>
                                            <span className="pos-more-btn-arrow">{isServicesPopoverOpen ? '▴' : '▾'}</span>
                                          </button>
                                        );
                                      })()}
                                    </div>
                                    {isOnCall && !isPickupAssigned && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setAssignDriverTarget(ord);
                                        }}
                                        title={`Assign Pickup for ${orderNum}`}
                                        style={{
                                          marginTop: '3px',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          gap: '6px',
                                          padding: '5px 12px',
                                          borderRadius: '6px',
                                          background: '#ffffff',
                                          border: '1.5px solid #60a5fa',
                                          color: '#2563eb',
                                          fontSize: '11.5px',
                                          fontWeight: 650,
                                          cursor: 'pointer',
                                          boxShadow: '0 1px 2px rgba(37,99,235,0.06)',
                                          width: 'fit-content',
                                          whiteSpace: 'nowrap'
                                        }}
                                      >
                                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                          <rect x="1" y="3" width="15" height="13"></rect>
                                          <polygon points="16 8 20 8 23 11 23 16 16 16 8"></polygon>
                                          <circle cx="5.5" cy="18.5" r="2.5"></circle>
                                          <circle cx="18.5" cy="18.5" r="2.5"></circle>
                                        </svg>
                                        <span>Assign Pickup</span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </td>
                            )}

                            {/* 4b. Weight (Mandatory Field Column - Click to Update Weight Dialog) */}
                            {isColVisible('weight') && (
                              <td
                                className="col-weight pos-td-editable"
                                style={{ verticalAlign: 'top', paddingTop: '14px', whiteSpace: 'nowrap' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setWeightModalTarget(ord);
                                }}
                                title={`Click to update weight for ${orderNum}`}
                              >
                                {(() => {
                                  const rawWeight = ord.weight_kg ?? ord.product_weight;
                                  const hasWeight = rawWeight !== undefined && rawWeight !== null && rawWeight !== '' && Number(rawWeight) > 0;
                                  return (
                                    <button
                                      type="button"
                                      className={`pos-weight-pill-btn ${hasWeight ? 'has-weight' : 'needs-weight'}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setWeightModalTarget(ord);
                                      }}
                                    >
                                      <span>⚖️</span>
                                      <span>{hasWeight ? `${Number(rawWeight).toFixed(1)} kg` : 'Add Weight *'}</span>
                                    </button>
                                  );
                                })()}
                              </td>
                            )}

                            {/* 5. Status (Clickable dot + label, update date/time, and staff name matching reference image) */}
                            {isColVisible('status') && (
                              <td className="col-status" style={{ verticalAlign: 'top', paddingTop: '12px' }}>
                                {(() => {
                                  const statusLabel =
                                    workStatus === 'In Progress' ? t('status_progress', 'In Progress') :
                                    workStatus === 'Ready' ? t('status_ready', 'Ready') :
                                    workStatus === 'Delivered' ? t('status_delivered', 'Delivered') :
                                    workStatus === 'Cancelled' ? t('status_cancelled', 'Cancelled') :
                                    t('status_received', 'Order Received');
                                  const statusMeta = formatStatusTimestamp(
                                    ord.status_updated_at || ord.updated_at || ord.created_at
                                  );
                                  const statusDateTimeText = statusMeta.dateTimeStr !== '—'
                                    ? statusMeta.dateTimeStr
                                    : orderCapturedStr;
                                  const statusStaffText =
                                    ord.status_updated_by ||
                                    ord.attend_staff_name ||
                                    ord.assigned_staff ||
                                    'Counter Staff';

                                  return (
                                    <button
                                      type="button"
                                      className="pos-status-cell-btn"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setStatusPanelOrder(ord);
                                        setStatusPanelTab('details');
                                      }}
                                      title="Click status to view order details, activity history, payment & collection info"
                                    >
                                      <span className="pos-status-cell-top" style={{ color: statusColor }}>
                                        <span className="pos-status-cell-dot" style={{ background: statusDotColor }} />
                                        <span>{statusLabel}</span>
                                      </span>
                                      <span className="pos-status-cell-time">{statusDateTimeText}</span>
                                      <span className="pos-status-cell-staff">By {statusStaffText}</span>
                                    </button>
                                  );
                                })()}
                              </td>
                            )}

                            {/* 6. Payment (Total Bill, Payment Status Pill, and Mode) */}
                            {isColVisible('payment') && (
                              <td
                                className="col-payment pos-td-editable"
                                style={{ verticalAlign: 'top', paddingTop: '14px', whiteSpace: 'nowrap' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPaymentModalTarget(ord);
                                }}
                                title={`Click to update payment for ${orderNum}`}
                              >
                                {(() => {
                                  const rawTotal = Number(ord.total_amount || ord.grand_total || ord.bill_amount || ord.amount || 0);
                                  const rawAdvance = Number(ord.advance_paid || ord.payment?.advance || 0);
                                  const rawBalance = Number(ord.balance_due ?? (rawTotal - rawAdvance));
                                  const payStatus = String(
                                    ord.payment_status ||
                                    ord.payment?.status ||
                                    (rawTotal > 0 && rawBalance <= 0 ? 'Paid' : rawAdvance > 0 ? 'Partially Paid' : 'Unpaid')
                                  );
                                  const payMode = ord.payment_method || ord.payment?.mode || 'Cash';

                                  const isPaid = payStatus.toLowerCase().includes('paid') && !payStatus.toLowerCase().includes('partial') && !payStatus.toLowerCase().includes('unpaid');
                                  const isPartial = payStatus.toLowerCase().includes('partial');

                                  return (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'flex-start' }}>
                                      {/* Amount and Paid status on the same horizontal line */}
                                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', whiteSpace: 'nowrap' }}>
                                        <span style={{ fontWeight: 800, fontSize: '13.5px', color: '#0f172a' }}>
                                          {currencySymbol}{rawTotal.toFixed(2)}
                                        </span>
                                        <span style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '3.5px',
                                          padding: '2px 7px',
                                          borderRadius: '5px',
                                          fontSize: '11px',
                                          fontWeight: 700,
                                          background: isPaid ? '#dcfce7' : isPartial ? '#fef3c7' : '#fee2e2',
                                          color: isPaid ? '#15803d' : isPartial ? '#b45309' : '#b91c1c',
                                          border: `1px solid ${isPaid ? '#bbf7d0' : isPartial ? '#fde68a' : '#fecaca'}`,
                                          lineHeight: 1.2
                                        }}>
                                          <span style={{ fontSize: '10px' }}>{isPaid ? '✓' : isPartial ? '●' : '✕'}</span>
                                          <span>{isPaid ? 'Paid' : isPartial ? 'Partially Paid' : 'Unpaid'}</span>
                                        </span>
                                      </div>
                                      <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 500 }}>
                                        via {payMode}
                                      </span>
                                    </div>
                                  );
                                })()}
                              </td>
                            )}

                            {/* 6b. GST Column (Click to open GST Update Dialog) */}
                            {isColVisible('gst') && (
                              <td
                                className="col-gst pos-td-editable"
                                style={{ verticalAlign: 'top', paddingTop: '14px', whiteSpace: 'nowrap' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setGstModalTarget(ord);
                                }}
                                title={`Click to update GST for ${orderNum}`}
                              >
                                {(() => {
                                  const isExempt = Boolean(ord.tax_exemption);
                                  const gstRateVal =
                                    ord.gst_rate !== undefined && ord.gst_rate !== null
                                      ? Number(ord.gst_rate)
                                      : isExempt
                                      ? 0
                                      : 5;
                                  const rawTotal = Number(ord.total_amount || ord.grand_total || ord.bill_amount || ord.amount || 0);
                                  const baseSub =
                                    ord.subtotal !== undefined && ord.subtotal !== null && Number(ord.subtotal) > 0
                                      ? Number(ord.subtotal)
                                      : gstRateVal > 0
                                      ? rawTotal / (1 + gstRateVal / 100)
                                      : rawTotal;
                                  const gstAmt =
                                    ord.gst_amount !== undefined && ord.gst_amount !== null
                                      ? Number(ord.gst_amount)
                                      : Number(((baseSub * gstRateVal) / 100).toFixed(2));

                                  return (
                                    <button
                                      type="button"
                                      className={`pos-gst-cell-btn ${gstRateVal === 0 ? 'exempt' : ''}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setGstModalTarget(ord);
                                      }}
                                    >
                                      <span>
                                        {gstRateVal === 0
                                          ? 'Exempt (0%)'
                                          : `${gstRateVal}% (${currencySymbol}${gstAmt.toFixed(2)})`}
                                      </span>
                                      <span style={{ fontSize: '10px', opacity: 0.7 }}>✎</span>
                                    </button>
                                  );
                                })()}
                              </td>
                            )}

                            {/* 7. Change Status Column (Dynamic Status Dropdown + Order Timestamp & Audit Log) */}
                            {isColVisible('order_details') && (
                              <td
                                className="col-order_details"
                                style={{ verticalAlign: 'top', paddingTop: '12px' }}
                                onClick={(e) => e.stopPropagation()}
                              >
                                {(() => {
                                  const rowKey = String(ord.id || ord.order_number || ord.order_id || '');
                                  const isMenuOpen = openChangeStatusMenu?.rowKey === rowKey;
                                  const statusChoices = [
                                    { value: 'Order Received', label: 'Order Received', dot: '#2563eb' },
                                    { value: 'In Progress', label: 'In Progress', dot: '#f59e0b' },
                                    { value: 'Ready', label: 'Ready', dot: '#10b981' },
                                    { value: 'Delivered', label: 'Delivered', dot: '#0284c7' },
                                    { value: 'Cancelled', label: 'Cancelled', dot: '#ef4444' },
                                  ];
                                  const currentChoice = statusChoices.find((c) => c.value === workStatus) || statusChoices[0];

                                  return (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', position: 'relative' }}>
                                      <div className="pos-row-status-dd-wrap">
                                        <button
                                          type="button"
                                          className={`pos-row-status-dd-btn ${isMenuOpen ? 'open' : ''}`}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            if (isMenuOpen) {
                                              setOpenChangeStatusMenu(null);
                                              return;
                                            }
                                            const rect = e.currentTarget.getBoundingClientRect();
                                            const menuHeight = 195;
                                            const spaceBelow = window.innerHeight - rect.bottom;
                                            const top =
                                              spaceBelow < menuHeight && rect.top > menuHeight
                                                ? rect.top - menuHeight - 4
                                                : rect.bottom + 4;
                                            setOpenChangeStatusMenu({
                                              rowKey,
                                              order: ord,
                                              workStatus,
                                              top,
                                              left: Math.min(rect.left, window.innerWidth - 190),
                                              minWidth: Math.max(rect.width, 180),
                                            });
                                          }}
                                          aria-expanded={isMenuOpen}
                                          title={`Change Status for ${orderNum}`}
                                        >
                                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                            <span
                                              className="pos-qe-status-dot"
                                              style={{ background: currentChoice.dot }}
                                            />
                                            <span>{currentChoice.label}</span>
                                          </span>
                                          <span style={{ fontSize: '10px', opacity: 0.7 }}>▾</span>
                                        </button>
                                      </div>

                                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: 550, color: '#64748b', whiteSpace: 'nowrap' }}>
                                        <span>{capturedDateStr}</span>
                                        <span style={{ color: '#94a3b8', fontSize: '9px' }}>•</span>
                                        <span>{capturedTimeStr}</span>
                                      </div>
                                    </div>
                                  );
                                })()}
                              </td>
                            )}

                            {/* 7b. Customer Message Column (Click to open Customer Message Dialog) */}
                            {isColVisible('customer_msg') && (
                              <td
                                className="col-customer_msg pos-td-editable"
                                style={{ verticalAlign: 'top', paddingTop: '14px', whiteSpace: 'nowrap' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCustomerMsgModalTarget(ord);
                                }}
                                title={`Click to send customer message for ${orderNum}`}
                              >
                                <button
                                  type="button"
                                  className="pos-gst-cell-btn"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCustomerMsgModalTarget(ord);
                                  }}
                                >
                                  <span>💬 Send Msg</span>
                                </button>
                              </td>
                            )}

                            {/* 8. Pickup & Delivery (Compact Action Buttons & Assigned status) */}
                            {isColVisible('pickup_delivery') && (
                              <td
                                className="col-pickup_delivery pos-td-editable"
                                style={{ verticalAlign: 'top', paddingTop: '14px' }}
                                onClick={() => setAssignDriverTarget(ord)}
                                title={`Click to Assign / Change Driver (${orderNum})`}
                              >
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', width: '120px' }}>
                                  {isPickupAssigned ? (
                                    <>
                                      <div
                                        title={ord.assigned_driver || 'Driver Assigned'}
                                        style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: '5px',
                                          padding: '4px 8px',
                                          background: '#f0fdf4',
                                          border: '1px solid #86efac',
                                          borderRadius: '6px',
                                          boxShadow: '0 1px 2px rgba(34,197,94,0.06)'
                                        }}
                                      >
                                        <span style={{ fontSize: '11px', flexShrink: 0 }}>🚚</span>
                                        <span style={{ fontSize: '11px', color: '#14532d', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                                          {ord.assigned_driver || 'Driver Assigned'}
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        className="pos-pickup-btn pos-driver-btn"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setAssignDriverTarget(ord);
                                        }}
                                        title={`Re-assign Driver for ${orderNum}`}
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          gap: '4px',
                                          padding: '3px 8px',
                                          height: '25px',
                                          borderRadius: '6px',
                                          border: '1px solid #94a3b8',
                                          background: '#ffffff',
                                          color: '#475569',
                                          fontSize: '11px',
                                          fontWeight: 600,
                                          cursor: 'pointer',
                                          boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                                          whiteSpace: 'nowrap'
                                        }}
                                      >
                                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                                          <circle cx="12" cy="7" r="4" />
                                        </svg>
                                        <span>{t('btn_change_driver', 'Change Driver')}</span>
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        className="pos-pickup-btn pos-schedule-btn"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setScheduleOrderTarget(ord);
                                        }}
                                        title={`Schedule Pickup/Delivery for ${orderNum}`}
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          gap: '4px',
                                          padding: '3px 8px',
                                          height: '25px',
                                          borderRadius: '6px',
                                          border: '1px solid #60a5fa',
                                          background: '#ffffff',
                                          color: '#2563eb',
                                          fontSize: '11px',
                                          fontWeight: 600,
                                          cursor: 'pointer',
                                          boxShadow: '0 1px 2px rgba(37,99,235,0.06)',
                                          whiteSpace: 'nowrap'
                                        }}
                                      >
                                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                          <line x1="16" y1="2" x2="16" y2="6" />
                                          <line x1="8" y1="2" x2="8" y2="6" />
                                          <line x1="3" y1="10" x2="21" y2="10" />
                                        </svg>
                                        <span>{t('btn_schedule', 'Schedule')}</span>
                                      </button>

                                      <button
                                        type="button"
                                        className="pos-pickup-btn pos-driver-btn"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setAssignDriverTarget(ord);
                                        }}
                                        title={`Assign Driver for ${orderNum}`}
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          gap: '4px',
                                          padding: '3px 8px',
                                          height: '25px',
                                          borderRadius: '6px',
                                          border: '1px solid #60a5fa',
                                          background: '#ffffff',
                                          color: '#2563eb',
                                          fontSize: '11px',
                                          fontWeight: 600,
                                          cursor: 'pointer',
                                          boxShadow: '0 1px 2px rgba(37,99,235,0.06)',
                                          whiteSpace: 'nowrap'
                                        }}
                                      >
                                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                                          <circle cx="12" cy="7" r="4" />
                                        </svg>
                                        <span>{t('btn_assign_driver', 'Assign Driver')}</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            )}

                            {/* 8b. Comments */}
                            {isColVisible('comments') && (
                              <td className="col-comments" style={{ verticalAlign: 'top', paddingTop: '14px', minWidth: '250px', maxWidth: '340px' }}>
                                {(() => {
                                  const commentText = ord.internal_notes || ord.comments || ord.notes || ord.special_instructions || ord.preference_notes || (isOnCall ? 'Gate delivery; call before arrival' : 'Handle with care - steam press');
                                  return (
                                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '5px', minWidth: '200px' }}>
                                      <span style={{ fontSize: '12px', marginTop: '1px', flexShrink: 0 }}>💬</span>
                                      <span style={{ fontSize: '12px', color: '#475569', lineHeight: 1.4, whiteSpace: 'normal', wordBreak: 'normal', overflowWrap: 'break-word' }} title={commentText}>
                                        {commentText}
                                      </span>
                                    </div>
                                  );
                                })()}
                              </td>
                            )}

                            {/* 9. Actions (2x2 Grid: 1. Bill, 2. WhatsApp / 1. Normal Edit, 2. Side Edit) */}
                            {isColVisible('actions') && (
                              <td className="col-actions" style={{ textAlign: 'right', paddingRight: '14px', verticalAlign: 'top', paddingTop: '14px' }}>
                                <div className="pos-icon-action-group">
                                  {/* Row 1, Col 1: Bill */}
                                  <button
                                    type="button"
                                    className="pos-icon-action-btn pos-btn-bill btn-bill"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setReceiptOrderTarget(ord);
                                    }}
                                    title={`1. Bill / Invoice (${orderNum})`}
                                    aria-label="Bill"
                                  >
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                                      <polyline points="14 2 14 8 20 8"></polyline>
                                      <line x1="16" y1="13" x2="8" y2="13"></line>
                                      <line x1="16" y1="17" x2="8" y2="17"></line>
                                    </svg>
                                  </button>

                                  {/* Row 1, Col 2: WhatsApp */}
                                  <button
                                    type="button"
                                    className="pos-icon-action-btn pos-btn-whatsapp btn-whatsapp"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenWhatsApp(ord);
                                    }}
                                    title={`2. Chat on WhatsApp (${custName})`}
                                    aria-label="WhatsApp"
                                  >
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
                                    </svg>
                                  </button>

                                  {/* Row 2, Col 1: Normal Edit */}
                                  <button
                                    type="button"
                                    className={`pos-icon-action-btn pos-btn-edit btn-edit-order ${isEditingThisOrder ? 'active-edit-btn' : ''}`}
                                    aria-expanded={isEditingThisOrder}
                                    aria-controls={`order-edit-accordion-${ord.id || ord.order_number}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenEditModal(ord);
                                    }}
                                    title={isEditingThisOrder ? `Close Normal Edit (${orderNum})` : `1. Normal Edit (${orderNum})`}
                                    aria-label="Normal Edit"
                                  >
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                                    </svg>
                                  </button>

                                  {/* Row 2, Col 2: Side Edit */}
                                  <button
                                    type="button"
                                    className="pos-icon-action-btn pos-btn-side btn-side-action"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSideEditTargetOrder(ord);
                                    }}
                                    title={`2. Open Side Edit Panel (${orderNum})`}
                                    aria-label="Side Edit"
                                  >
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                                      <line x1="9" y1="3" x2="9" y2="21"></line>
                                      <path d="M14 9l3 3-3 3"></path>
                                    </svg>
                                  </button>
                                </div>
                              </td>
                            )}

                            {/* 10. Driver */}
                            {isColVisible('driver') && (
                              <td
                                className="col-driver pos-td-editable"
                                style={{ verticalAlign: 'top', paddingTop: '14px' }}
                                onClick={() => setAssignDriverTarget(ord)}
                                title={`Click to Assign / Change Driver (${orderNum})`}
                              >
                                {(() => {
                                  const driverName = ord.assigned_driver || ord.assigned_driver_full || ord.assigned_staff || (isOnCall ? 'Karthik S. (Fleet #2)' : 'Ramesh (Store Driver)');
                                  return (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
                                      <span style={{ fontSize: '13px', flexShrink: 0 }}>🚚</span>
                                      <span style={{ fontSize: '12.5px', fontWeight: 650, color: '#0f172a', whiteSpace: 'nowrap' }}>
                                        {driverName}
                                      </span>
                                    </div>
                                  );
                                })()}
                              </td>
                            )}

                            {/* 12. PIN Code */}
                            {isColVisible('pincode') && (
                              <td className="col-pincode" style={{ verticalAlign: 'top', paddingTop: '14px' }}>
                                {(() => {
                                  const pin = ord.pincode || ord.pin_code || ord.customer?.pincode || '632401';
                                  return (
                                    <span style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      padding: '2px 7px',
                                      borderRadius: '5px',
                                      background: '#f8fafc',
                                      border: '1px solid #e2e8f0',
                                      fontSize: '12px',
                                      fontWeight: 700,
                                      color: '#334155',
                                      whiteSpace: 'nowrap'
                                    }}>
                                      <span>📍</span>
                                      <span>{pin}</span>
                                    </span>
                                  );
                                })()}
                              </td>
                            )}

                            {/* 13. Email */}
                            {isColVisible('email') && (
                              <td className="col-email" style={{ verticalAlign: 'top', paddingTop: '14px', maxWidth: '180px' }}>
                                {(() => {
                                  const emailAddr = ord.email || ord.customer?.email || `${(custName || 'customer').toLowerCase().replace(/[^a-z0-9]/g, '') || 'client'}@washdoor.in`;
                                  return (
                                    <a
                                      href={`mailto:${emailAddr}`}
                                      style={{ fontSize: '12px', color: '#2563eb', textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', alignItems: 'center', gap: '4px' }}
                                      title={emailAddr}
                                    >
                                      <span>✉️</span>
                                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{emailAddr}</span>
                                    </a>
                                  );
                                })()}
                              </td>
                            )}

                            {/* 14. Business Name */}
                            {isColVisible('business_name') && (
                              <td className="col-business_name" style={{ verticalAlign: 'top', paddingTop: '14px' }}>
                                {(() => {
                                  const bName = ord.business_name || ord.company_name || ord.customer?.business_name || (custName ? `${custName} Co.` : 'Washdoor Retail');
                                  return (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                      <span style={{ fontSize: '12px' }}>🏢</span>
                                      <span style={{ fontSize: '12.5px', fontWeight: 650, color: '#0f172a' }}>
                                        {bName}
                                      </span>
                                    </div>
                                  );
                                })()}
                              </td>
                            )}

                            {/* 15. Communication Preference */}
                            {isColVisible('communication_pref') && (
                              <td className="col-communication_pref" style={{ verticalAlign: 'top', paddingTop: '14px' }}>
                                {(() => {
                                  const pref = ord.communication_pref || ord.communicationPreference || ord.communication_preference || 'WhatsApp';
                                  const isWA = pref.toLowerCase().includes('what');
                                  const isSMS = pref.toLowerCase().includes('sms');
                                  return (
                                    <span style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      padding: '3px 8px',
                                      borderRadius: '6px',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      background: isWA ? '#f0fdf4' : isSMS ? '#fef3c7' : '#eff6ff',
                                      color: isWA ? '#15803d' : isSMS ? '#b45309' : '#1d4ed8',
                                      border: `1px solid ${isWA ? '#bbf7d0' : isSMS ? '#fde68a' : '#bfdbfe'}`
                                    }}>
                                      <span>{isWA ? '💬' : isSMS ? '📱' : '✉️'}</span>
                                      <span>{pref}</span>
                                    </span>
                                  );
                                })()}
                              </td>
                            )}

                            {/* 16. Date of Birth */}
                            {isColVisible('dob') && (
                              <td className="col-dob" style={{ verticalAlign: 'top', paddingTop: '14px', minWidth: '155px', whiteSpace: 'nowrap' }}>
                                {(() => {
                                  const dobVal = ord.dob || ord.date_of_birth || ord.customer?.dob || '12 Oct 1994';
                                  return (
                                    <span style={{ fontSize: '12px', color: '#475569', display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' }}>
                                      <span>🎂</span>
                                      <span>{dobVal}</span>
                                    </span>
                                  );
                                })()}
                              </td>
                            )}

                            {/* 17. Tax Exemption */}
                            {isColVisible('tax_exemption') && (
                              <td className="col-tax_exemption" style={{ verticalAlign: 'top', paddingTop: '14px' }}>
                                {(() => {
                                  const isExempt = Boolean(ord.tax_exemption ?? ord.taxExempt ?? ord.customer?.tax_exemption);
                                  return (
                                    <span style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      padding: '3px 8px',
                                      borderRadius: '6px',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      background: isExempt ? '#dcfce7' : '#f1f5f9',
                                      color: isExempt ? '#15803d' : '#475569',
                                      border: `1px solid ${isExempt ? '#bbf7d0' : '#e2e8f0'}`
                                    }}>
                                      <span>{isExempt ? '✓ Exempt' : 'Standard 5%'}</span>
                                    </span>
                                  );
                                })()}
                              </td>
                            )}
                          </tr>

                          {/* ── Inline Edit Dropdown Accordion Row ── */}
                          {isEditingThisOrder && editFormData && (
                            <tr key={`${orderNum}_edit_dropdown_card`} className="pos-edit-dropdown-row">
                              <td
                                colSpan={selectedColumns.length}
                                className="pos-inline-edit-wrap"
                              >
                                <div
                                  className="pos-inline-edit-sticky"
                                  style={tableViewportWidth && typeof window !== 'undefined' && window.innerWidth > 768 ? { width: `${Math.max(320, tableViewportWidth - 28)}px`, maxWidth: 'calc(100% - 24px)' } : undefined}
                                >
                                  <div className="pos-inline-edit-card">
                                    <OrdersNewModule
                                      currencySymbol={currencySymbol}
                                      embeddedEditOnly
                                      editingOrder={editingOrderRecord}
                                      showToast={showToast}
                                      onCloseEdit={() => setEditingOrderRecord(null)}
                                      onSaveEditedOrder={(updatedOrder) => {
                                        if (onUpdateOrder) {
                                          onUpdateOrder(updatedOrder);
                                        } else {
                                          try {
                                            const cached = localStorage.getItem('washdoor_orders_cache');
                                            if (cached) {
                                              const list = JSON.parse(cached);
                                              const nextList = list.map((o) =>
                                                o.id === updatedOrder.id || o.order_number === updatedOrder.order_number ? updatedOrder : o
                                              );
                                              localStorage.setItem('washdoor_orders_cache', JSON.stringify(nextList));
                                            }
                                          } catch {}
                                          onOrderCreated?.(updatedOrder);
                                        }
                                        setEditingOrderRecord(updatedOrder);
                                        const saveKey = updatedOrder.order_number || updatedOrder.id || updatedOrder.work_number;
                                        if (saveKey) {
                                          updateOrderInSupabase(saveKey, {
                                            status: updatedOrder.status,
                                            order_status: updatedOrder.order_status,
                                            total_amount: updatedOrder.total_amount,
                                            items: updatedOrder.items,
                                            customer_name: updatedOrder.customer_name,
                                            mobile_number: updatedOrder.mobile_number,
                                            address: updatedOrder.address,
                                            payment_status: updatedOrder.payment_status,
                                            payment_method: updatedOrder.payment_method,
                                            advance_paid: updatedOrder.advance_paid,
                                          }).catch(() => {});
                                        }
                                        showToast?.(`✅ Order ${updatedOrder.order_number || ''} updated!`);
                                      }}
                                    />
                                </div>
                              </div>
                            </td>
                          </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                    </tbody>
                  </table>
                </div>
                    );
                  })()}
                {/* ── Orders Table Footer Pagination Bar ── */}
                <div className="pagination-bar pos-table-pagination-footer" role="navigation" aria-label="Orders table pagination">
                  <div className="pagination-size-wrap">
                    <span className="pagination-size-label">Rows per page:</span>
                    <select
                      className="pagination-size-select"
                      value={ordersPageSizeKey}
                      onChange={(e) => { setOrdersPageSizeKey(e.target.value); setOrdersPage(1); }}
                      aria-label="Rows per page"
                    >
                      <option value="5">5</option>
                      <option value="10">10</option>
                      <option value="20">20</option>
                      <option value="50">50</option>
                      <option value="all">All</option>
                    </select>
                  </div>
                  <span className="pagination-range">
                    {filteredOrders.length === 0 ? 0 : ((ordersPage - 1) * ORDERS_PER_PAGE) + 1}–{Math.min(ordersPage * ORDERS_PER_PAGE, filteredOrders.length)} of {filteredOrders.length}
                  </span>
                  <div className="pagination-controls">
                    <button
                      type="button"
                      className="pagination-icon-btn"
                      onClick={() => setOrdersPage(1)}
                      disabled={ordersPage <= 1}
                      title="First page"
                      aria-label="First page"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.41 16.59 13.82 12l4.59-4.59L17 6l-6 6 6 6zM6 6h2v12H6z" /></svg>
                    </button>
                    <button
                      type="button"
                      className="pagination-icon-btn"
                      onClick={() => setOrdersPage(p => Math.max(1, p - 1))}
                      disabled={ordersPage <= 1}
                      title="Previous page"
                      aria-label="Previous page"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.41 16.59 10.83 12l4.58-4.59L14 6l-6 6 6 6z" /></svg>
                    </button>
                    <button
                      type="button"
                      className="pagination-icon-btn"
                      onClick={() => setOrdersPage(p => Math.min(ordersTotalPages, p + 1))}
                      disabled={ordersPage >= ordersTotalPages}
                      title="Next page"
                      aria-label="Next page"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z" /></svg>
                    </button>
                    <button
                      type="button"
                      className="pagination-icon-btn"
                      onClick={() => setOrdersPage(ordersTotalPages)}
                      disabled={ordersPage >= ordersTotalPages}
                      title="Last page"
                      aria-label="Last page"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.59 7.41 10.18 12l-4.59 4.59L7 18l6-6-6-6zM16 6h2v12h-2z" /></svg>
                    </button>
                  </div>
                </div>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        /* ── 3-Column POS Workstation ── */
        <div className="pos-module-grid">
          {/* ── Column 1: Product & Garment Catalog ── */}
          <div className="pos-card-panel">
            <div className="pos-panel-header">
              <div className="pos-panel-title">
                <span>👕</span> Garments &amp; Catalog
                <span className="pos-pill-count">{filteredProducts.length} items</span>
              </div>
            </div>

            {/* Catalog Search */}
            <div className="pos-catalog-search-wrap">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                className="pos-catalog-search-input"
                placeholder="Search garments (shirt, jeans, saree...)"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
              />
            </div>

            {/* Category Tabs */}
            <div className="pos-catalog-tabs">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`pos-catalog-tab-btn ${activeCategory === cat ? 'active' : ''}`}
                  onClick={() => setActiveCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Products Grid */}
            <div className="pos-items-grid">
              {filteredProducts.map((prod) => {
                const inCartQty = cart
                  .filter((c) => c.id === prod.id)
                  .reduce((s, c) => s + c.qty, 0);

                return (
                  <div
                    key={prod.id}
                    className={`pos-item-card ${inCartQty > 0 ? 'in-cart' : ''}`}
                    onClick={() => handleAddToCart(prod)}
                    title={`Click to add ${prod.name} (${currencySymbol}${prod.price || prod.base_price})`}
                  >
                    {inCartQty > 0 && (
                      <span className="pos-item-in-cart-badge">{inCartQty}</span>
                    )}
                    <div className="pos-item-img-box">
                      <ClothIllustration itemId={prod.id} size={46} />
                    </div>
                    <div className="pos-item-title">{prod.name}</div>
                    <div className="pos-item-price-tag">
                      {currencySymbol}{prod.price || prod.base_price || 20}
                    </div>
                    <button
                      type="button"
                      className="pos-item-add-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAddToCart(prod);
                      }}
                    >
                      ＋ Add
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── Column 2: Order Cart & Billing Summary ── */}
          <div className="pos-card-panel">
            <div className="pos-panel-header">
              <div className="pos-panel-title">
                <span>🧺</span> Active Cart
                <span className="pos-pill-count">{totalItemsCount} pcs</span>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearCart}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#f87171',
                    fontSize: '12px',
                    fontWeight: '600',
                    cursor: 'pointer',
                  }}
                >
                  Clear Cart
                </button>
              )}
            </div>

            {/* Cart Table / Items List */}
            {cart.length === 0 ? (
              <div className="pos-cart-empty">
                <div className="pos-cart-empty-icon">🧺</div>
                <div style={{ fontWeight: 650, color: 'var(--text-secondary, #475569)', fontSize: '14px' }}>Cart is Empty</div>
                <div style={{ fontSize: '12.5px' }}>
                  Select garments from the catalog to build an intake order.
                </div>
              </div>
            ) : (
              <div className="pos-cart-list">
                {cart.map((item, idx) => (
                  <div key={`${item.id}-${idx}`} className="pos-cart-row">
                    <div className="pos-cart-item-info">
                      <div className="pos-cart-item-thumb">
                        <ClothIllustration itemId={item.id} size={28} />
                      </div>
                      <div className="pos-cart-item-meta">
                        <div className="pos-cart-item-name">{item.name}</div>
                        <ServiceTypeSelect
                          selectClassName="pos-cart-service-select"
                          value={item.service}
                          onChange={(val) => handleItemServiceChange(idx, val)}
                          title="Change service treatment"
                          allowAdd={false}
                        />
                      </div>
                    </div>

                    {/* Quantity Stepper */}
                    <div className="pos-cart-stepper">
                      <button
                        type="button"
                        className="pos-stepper-btn"
                        onClick={() => handleUpdateItemQty(idx, -1)}
                        title="Decrease"
                      >
                        -
                      </button>
                      <span className="pos-stepper-val">{item.qty}</span>
                      <button
                        type="button"
                        className="pos-stepper-btn"
                        onClick={() => handleUpdateItemQty(idx, 1)}
                        title="Increase"
                      >
                        +
                      </button>
                    </div>

                    <div className="pos-cart-amount">
                      {currencySymbol}{item.amount}
                    </div>

                    <button
                      type="button"
                      className="pos-cart-del-btn"
                      onClick={() => handleRemoveItem(idx)}
                      title="Remove item"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Care Notes */}
            <div className="pos-field-group">
              <label className="pos-field-label">Special Care &amp; Order Notes</label>
              <textarea
                className="pos-textarea"
                placeholder="e.g. Extra starch on shirts, gentle wash for silk saree..."
                value={specialNotes}
                onChange={(e) => setSpecialNotes(e.target.value)}
              />
            </div>

            {/* Financial Breakdown */}
            <div className="pos-summary-box">
              <div className="pos-summary-line">
                <span>Garment Items:</span>
                <strong>{totalItemsCount} pieces</strong>
              </div>
              <div className="pos-summary-line">
                <span>Subtotal:</span>
                <strong>{currencySymbol}{subtotal.toFixed(2)}</strong>
              </div>
              <div className="pos-summary-line">
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={effectiveTaxExempt}
                    onChange={(e) => setTaxExemption(e.target.checked)}
                  />
                  <span>Tax Exempt (0% GST)</span>
                </label>
                <strong>{currencySymbol}{gstAmount.toFixed(2)}</strong>
              </div>
              {discountPercent > 0 && (
                <div className="pos-summary-line" style={{ color: '#4ade80' }}>
                  <span>Discount ({discountPercent}%):</span>
                  <strong>- {currencySymbol}{discountAmount.toFixed(2)}</strong>
                </div>
              )}
              <div className="pos-summary-line grand">
                <span>Grand Total:</span>
                <strong>{currencySymbol}{grandTotal.toFixed(2)}</strong>
              </div>
            </div>
          </div>

          {/* ── Column 3: Customer Lookup & Checkout ── */}
          <div className="pos-card-panel pos-col-customer-wrap">
            <div className="pos-panel-header">
              <div className="pos-panel-title">
                <span>👤</span> Customer &amp; Dispatch
              </div>
              {selectedCustomer && (
                <button
                  type="button"
                  onClick={handleClearCustomer}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#38bdf8',
                    fontSize: '11.5px',
                    fontWeight: '600',
                    cursor: 'pointer',
                  }}
                >
                  Change
                </button>
              )}
            </div>

            {/* Selected Customer Card or Search / Walk-in Toggle */}
            {selectedCustomer ? (
              <div className="pos-selected-cust-card">
                <div className="pos-selected-cust-info">
                  <div className="pos-selected-cust-name">
                    <span>{selectedCustomer.customer_name}</span>
                    <span style={{ fontSize: '10.5px', padding: '1px 6px', borderRadius: '4px', background: '#0284c7', color: '#fff' }}>
                      {selectedCustomer.customer_id || 'REGISTERED'}
                    </span>
                  </div>
                  <div className="pos-selected-cust-phone">
                    📞 <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{formatPhoneDisplay(selectedCustomer.mobile_number)}</span>
                  </div>
                  {selectedCustomer.address && (
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted, #64748b)' }}>
                      📍 {selectedCustomer.address}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="pos-cart-del-btn"
                  onClick={handleClearCustomer}
                  title="Deselect customer"
                >
                  ✕
                </button>
              </div>
            ) : (
              <>
                {/* Customer Mode Tabs */}
                <div className="pos-cust-mode-tabs">
                  <button
                    type="button"
                    className={`pos-cust-mode-btn ${customerMode === 'search' ? 'active' : ''}`}
                    onClick={() => setCustomerMode('search')}
                  >
                    Lookup Existing
                  </button>
                  <button
                    type="button"
                    className={`pos-cust-mode-btn ${customerMode === 'walk-in' ? 'active' : ''}`}
                    onClick={() => setCustomerMode('walk-in')}
                  >
                    Walk-In / New
                  </button>
                </div>

                {customerMode === 'search' ? (
                  <div className="pos-field-group">
                    <label className="pos-field-label">Search Registered Customers</label>
                    <div className="pos-search-input-wrap">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="11" cy="11" r="8" />
                        <line x1="21" y1="21" x2="16.65" y2="16.65" />
                      </svg>
                      <input
                        type="text"
                        className="pos-search-input"
                        placeholder="Search by customer name, phone, or ID..."
                        value={customerSearchQuery}
                        onChange={(e) => setCustomerSearchQuery(e.target.value)}
                      />
                    </div>

                    {/* Search Results Dropdown */}
                    {customerResults.length > 0 && (
                      <div className="pos-search-results-list">
                        {customerResults.map((c) => (
                          <div
                            key={c.id || c.customer_id}
                            className="pos-search-result-item"
                            onClick={() => handleSelectCustomer(c)}
                          >
                            <div>
                              <div className="pos-search-result-name">
                                {c.customer_name}
                              </div>
                              <div className="pos-search-result-phone">
                                {formatPhoneDisplay(c.mobile_number)}
                              </div>
                            </div>
                            <span className="pos-search-result-id">
                              {c.customer_id}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="pos-field-group">
                    <label className="pos-field-label">
                      Customer Name <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="pos-input"
                      placeholder="e.g. Ramesh Kumar"
                      value={walkinName}
                      onChange={(e) => setWalkinName(e.target.value)}
                    />
                  </div>

                  <div className="pos-field-group">
                    <label className="pos-field-label">
                      Mobile Number (10 digits) <span className="req">*</span>
                    </label>
                    <input
                      type="tel"
                      className="pos-input"
                      placeholder="9876543210"
                      maxLength={14}
                      value={walkinPhone}
                      onChange={(e) => setWalkinPhone(e.target.value)}
                    />
                  </div>

                  <div className="pos-field-group">
                    <label className="pos-field-label">Address / Landmark</label>
                    <input
                      type="text"
                      className="pos-input"
                      placeholder="Area, Street or Flat No."
                      value={walkinAddress}
                      onChange={(e) => setWalkinAddress(e.target.value)}
                    />
                  </div>
                </>
              )}
            </>
          )}

          {/* Service Settings */}
          <div className="pos-field-group">
            <ServiceTypeSelect
              label="Primary Intake Category"
              labelClassName="pos-field-label"
              selectClassName="pos-select"
              value={serviceCategory}
              onChange={setServiceCategory}
              onServiceAdded={(added, isNew) => {
                if (isNew) showToast?.(`✅ Added service type "${added}"`);
              }}
            />
          </div>

          <div className="pos-field-group">
            <label className="pos-field-label">Intake Method</label>
            <select
              className="pos-select"
              value={intakeType}
              onChange={(e) => setIntakeType(e.target.value)}
            >
              <option value="Walk-In">Walk-In (Counter Intake)</option>
              <option value="On-Call">On-Call (Phone Order)</option>
              <option value="Pickup">Doorstep Pickup</option>
            </select>
          </div>

          {/* Delivery Date */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div className="pos-field-group">
              <label className="pos-field-label">Intake Date</label>
              <input
                type="date"
                className="pos-input"
                value={pickupDate}
                onChange={(e) => setPickupDate(e.target.value)}
              />
            </div>

            <div className="pos-field-group">
              <label className="pos-field-label">Target Delivery</label>
              <input
                type="date"
                className="pos-input"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
              />
            </div>
          </div>

          {/* Attend Staff Name & Assigned Pickup / Delivery Person */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div className="pos-field-group">
              <label className="pos-field-label">Attend Staff Name</label>
              <input
                type="text"
                className="pos-input"
                placeholder="e.g. Ravi Kumar"
                value={intakeAttendStaff}
                onChange={(e) => setIntakeAttendStaff(e.target.value)}
              />
            </div>

            <div className="pos-field-group">
              <label className="pos-field-label">Assigned Pickup &amp; Delivery</label>
              <input
                type="text"
                className="pos-input"
                placeholder="e.g. Ramesh Kumar"
                value={intakePickupPerson}
                onChange={(e) => setIntakePickupPerson(e.target.value)}
              />
            </div>
          </div>

          {/* Checkout & Hold Action Buttons */}
          <div className="pos-checkout-actions">
            <button
              type="button"
              className="pos-btn-primary"
              disabled={isSubmitting || cart.length === 0}
              onClick={handleBookOrder}
              title="Book order and generate invoice"
            >
              {isSubmitting ? (
                <>
                  <span className="sync-spinner" style={{ width: '16px', height: '16px' }} />
                  Processing Order...
                </>
              ) : (
                <>
                  <span>✓</span> Book Order &amp; Print Bill ({currencySymbol}{grandTotal.toFixed(2)})
                </>
              )}
            </button>

            <button
              type="button"
              className="pos-btn-hold"
              onClick={handleHoldOrder}
              title="Park this cart and serve next customer"
            >
              <span>⏸</span> Park / Hold Order
            </button>
          </div>
        </div>
      </div>
      )}

      {/* ── Held Orders Modal ── */}
      {isHeldModalOpen && (
        <div className="pos-held-modal-backdrop" onClick={() => setIsHeldModalOpen(false)}>
          <div className="pos-held-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border, #e2e8f0)', paddingBottom: '12px', marginBottom: '8px' }}>
              <div className="pos-dialog-title" style={{ fontSize: '16px' }}>
                ⏸ Parked / Held Orders ({heldOrders.length})
              </div>
              <button
                type="button"
                className="pos-dialog-close-btn"
                onClick={() => setIsHeldModalOpen(false)}
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            {heldOrders.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '30px 10px', color: 'var(--text-muted, #64748b)' }}>
                No held orders at the moment.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '360px', overflowY: 'auto' }}>
                {heldOrders.map((item) => (
                  <div
                    key={item.id}
                    className="pos-held-card"
                  >
                    <div>
                      <div className="pos-held-order-title">
                        {item.selectedCustomer?.customer_name || item.walkinName || 'Walk-In Customer'}
                      </div>
                      <div className="pos-held-order-meta">
                        {item.totalItemsCount} items • Held at {item.heldAt}
                      </div>
                    </div>

                    <div className="pos-status-actions-bar" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <strong className="pos-held-order-amount">
                        {currencySymbol}{item.grandTotal?.toFixed(2)}
                      </strong>
                      <button
                        type="button"
                        className="pos-action-btn active"
                        style={{ padding: '6px 10px', fontSize: '12px' }}
                        onClick={() => handleRestoreHeld(item)}
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        className="pos-cart-del-btn"
                        onClick={() => handleDeleteHeld(item.id)}
                        title="Delete held order"
                      >
                        🗑
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Schedule Pickup / Delivery Modal ── */}
      <ScheduleDeliveryModal
        isOpen={Boolean(scheduleOrderTarget)}
        order={scheduleOrderTarget}
        onClose={() => setScheduleOrderTarget(null)}
        onConfirmSchedule={({ scheduleType, scheduleDate, scheduleSlot }) => {
          showToast?.(`✅ ${scheduleType} scheduled for ${scheduleDate} (${scheduleSlot.split(' ')[0]})`);
        }}
      />

      {/* ── Assign Driver Modal ── */}
      <DriverAssignModal
        isOpen={Boolean(assignDriverTarget)}
        order={assignDriverTarget}
        onClose={() => setAssignDriverTarget(null)}
        onAssignDriver={handleAssignDriverSubmit}
      />

      {/* ── Portal for Inline Change Status Dropdown (prevents table overflow clipping) ── */}
      {openChangeStatusMenu &&
        createPortal(
          <div
            className="pos-row-status-dd-menu pos-row-status-dd-portal"
            style={{
              position: 'fixed',
              top: `${openChangeStatusMenu.top}px`,
              left: `${openChangeStatusMenu.left}px`,
              minWidth: `${openChangeStatusMenu.minWidth}px`,
              zIndex: 9999,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {[
              { value: 'Order Received', label: 'Order Received', dot: '#2563eb' },
              { value: 'In Progress', label: 'In Progress', dot: '#f59e0b' },
              { value: 'Ready', label: 'Ready', dot: '#10b981' },
              { value: 'Delivered', label: 'Delivered', dot: '#0284c7' },
              { value: 'Cancelled', label: 'Cancelled', dot: '#ef4444' },
            ].map((choice) => (
              <button
                key={choice.value}
                type="button"
                className={`pos-row-status-dd-item ${openChangeStatusMenu.workStatus === choice.value ? 'active' : ''}`}
                onClick={() => handleDirectRowStatusChange(openChangeStatusMenu.order, choice.value)}
              >
                <span
                  className="pos-qe-status-dot"
                  style={{ background: choice.dot }}
                />
                <span>
                  {choice.label}
                  {openChangeStatusMenu.workStatus === choice.value ? ' (Current)' : ''}
                </span>
              </button>
            ))}
          </div>,
          document.body
        )}

      {/* ── Dedicated Weight Update Modal ── */}
      <WeightUpdateModal
        isOpen={Boolean(weightModalTarget)}
        order={weightModalTarget}
        onClose={() => setWeightModalTarget(null)}
        onSaveWeight={(updatedOrder) => {
          if (onUpdateOrder) {
            onUpdateOrder(updatedOrder);
          } else {
            try {
              const cached = localStorage.getItem('washdoor_orders_cache');
              if (cached) {
                const list = JSON.parse(cached);
                const nextList = list.map((o) =>
                  o.id === updatedOrder.id || o.order_number === updatedOrder.order_number
                    ? updatedOrder
                    : o
                );
                localStorage.setItem('washdoor_orders_cache', JSON.stringify(nextList));
              }
            } catch {}
            onOrderCreated?.(updatedOrder);
          }

          const saveKey = updatedOrder.order_number || updatedOrder.id || updatedOrder.work_number;
          if (saveKey) {
            updateOrderInSupabase(saveKey, {
              weight_kg: updatedOrder.weight_kg,
              product_weight: updatedOrder.product_weight,
            }).catch(() => {});
          }
          showToast?.(
            `⚖️ Weight updated to ${updatedOrder.weight_kg} kg for ${updatedOrder.order_number || 'Order'}`
          );
        }}
      />

      {/* ── Dedicated Payment Update Modal ── */}
      <PaymentUpdateModal
        isOpen={Boolean(paymentModalTarget)}
        order={paymentModalTarget}
        currencySymbol={currencySymbol}
        onClose={() => setPaymentModalTarget(null)}
        onSavePayment={(updatedOrder) => {
          if (onUpdateOrder) {
            onUpdateOrder(updatedOrder);
          } else {
            try {
              const cached = localStorage.getItem('washdoor_orders_cache');
              if (cached) {
                const list = JSON.parse(cached);
                const nextList = list.map((o) =>
                  o.id === updatedOrder.id || o.order_number === updatedOrder.order_number
                    ? updatedOrder
                    : o
                );
                localStorage.setItem('washdoor_orders_cache', JSON.stringify(nextList));
              }
            } catch {}
            onOrderCreated?.(updatedOrder);
          }

          const saveKey = updatedOrder.order_number || updatedOrder.id || updatedOrder.work_number;
          if (saveKey) {
            updateOrderInSupabase(saveKey, {
              payment_status: updatedOrder.payment_status,
              payment_method: updatedOrder.payment_method,
              advance_paid: updatedOrder.advance_paid,
              balance_due: updatedOrder.balance_due,
            }).catch(() => {});
          }
          showToast?.(
            `💳 Payment updated (${updatedOrder.payment_status} via ${updatedOrder.payment_method}) for ${updatedOrder.order_number || 'Order'}`
          );
        }}
      />

      {/* ── Dedicated GST Update Modal ── */}
      <GstUpdateModal
        isOpen={Boolean(gstModalTarget)}
        order={gstModalTarget}
        currencySymbol={currencySymbol}
        onClose={() => setGstModalTarget(null)}
        onSaveGst={(updatedOrder) => {
          if (onUpdateOrder) {
            onUpdateOrder(updatedOrder);
          } else {
            try {
              const cached = localStorage.getItem('washdoor_orders_cache');
              if (cached) {
                const list = JSON.parse(cached);
                const nextList = list.map((o) =>
                  o.id === updatedOrder.id || o.order_number === updatedOrder.order_number
                    ? updatedOrder
                    : o
                );
                localStorage.setItem('washdoor_orders_cache', JSON.stringify(nextList));
              }
            } catch {}
            onOrderCreated?.(updatedOrder);
          }

          const saveKey = updatedOrder.order_number || updatedOrder.id || updatedOrder.work_number;
          if (saveKey) {
            updateOrderInSupabase(saveKey, {
              total_amount: updatedOrder.total_amount,
              tax_exemption: updatedOrder.tax_exemption,
            }).catch(() => {});
          }
          showToast?.(
            `🧾 GST updated (${updatedOrder.gst_rate === 0 ? 'Exempt 0%' : `${updatedOrder.gst_rate}%`}) for ${updatedOrder.order_number || 'Order'}`
          );
        }}
      />

      {/* ── Dedicated Customer Message Modal ── */}
      <CustomerMessageModal
        isOpen={Boolean(customerMsgModalTarget)}
        order={customerMsgModalTarget}
        currencySymbol={currencySymbol}
        onClose={() => setCustomerMsgModalTarget(null)}
        showToast={showToast}
      />

      {/* ── Standalone Static Side Edit Panel (matching reference mockup) ── */}
      <SideEditPanel
        isOpen={Boolean(sideEditTargetOrder)}
        order={sideEditTargetOrder}
        onClose={() => setSideEditTargetOrder(null)}
        showToast={showToast}
        currencySymbol={currencySymbol}
        onUpdateOrder={(updated) => {
          if (onUpdateOrder) {
            onUpdateOrder(updated);
          } else {
            try {
              const cached = localStorage.getItem('washdoor_orders_cache');
              if (cached) {
                const list = JSON.parse(cached);
                const nextList = list.map((o) =>
                  o.id === updated.id || o.order_number === updated.order_number ? updated : o
                );
                localStorage.setItem('washdoor_orders_cache', JSON.stringify(nextList));
              }
            } catch {}
            onOrderCreated?.(updated);
          }

          // Bidirectional sync: If inline edit is open for this order, synchronize its state
          if (editingOrderRecord && (editingOrderRecord.id === updated.id || editingOrderRecord.order_number === updated.order_number)) {
            setEditingOrderRecord(updated);
            const syncPickup = splitIsoToLocalDateAndTime(updated.scheduled_pickup_at);
            const syncDelivery = splitIsoToLocalDateAndTime(updated.scheduled_delivery_at);
            setEditFormData((prev) => prev ? {
              ...prev,
              order_type: updated.order_type,
              expected_delivery: updated.expected_delivery,
              scheduled_pickup_at: updated.scheduled_pickup_at || null,
              scheduled_delivery_at: updated.scheduled_delivery_at || null,
              scheduled_pickup_date: syncPickup.date,
              scheduled_pickup_time: syncPickup.time,
              scheduled_delivery_date: syncDelivery.date,
              scheduled_delivery_time: syncDelivery.time,
              initial_scheduled_pickup_at: updated.scheduled_pickup_at || null,
            } : prev);
            if (updated.items && Array.isArray(updated.items)) {
              setEditCart(updated.items);
            }
            if (updated.garment_inspections) {
              setEditInspections(updated.garment_inspections);
            }
          }

          // Direct Supabase update
          const saveKey = updated.order_number || updated.id || updated.work_number;
          if (saveKey) {
            updateOrderInSupabase(saveKey, {
              status: updated.status,
              orderStatus: updated.status,
              customerName: updated.customer_name,
              mobileNumber: updated.mobile_number,
              alternatePhone: updated.alternate_phone,
              email: updated.email,
              address: updated.address,
              serviceCategory: updated.service_category,
              orderType: updated.order_type,
              expectedDelivery: updated.expected_delivery,
              deliveryDate: updated.expected_delivery,
              ...(isOnCallOrderType(updated.order_type)
                ? {
                    scheduled_pickup_at: updated.scheduled_pickup_at,
                    scheduled_delivery_at: updated.scheduled_delivery_at,
                  }
                : {}),
              priority: updated.priority || 'Normal',
              orderNotes: updated.comments,
              subtotal: updated.subtotal || updated.payment?.subtotal,
              discountAmount: updated.discount_amount || updated.payment?.discount,
              taxAmount: updated.tax_amount || updated.payment?.tax,
              totalAmount: updated.total_amount || updated.grand_total,
              advancePaid: updated.advance_paid,
              paymentStatus: updated.payment_status,
              paymentMethod: updated.payment_method || updated.payment?.mode || 'Cash',
              assignedStaff: updated.attend_staff_name || updated.assigned_staff || updated.assigned_driver,
              attend_staff_name: updated.attend_staff_name,
              assigned_pickup_delivery_person: updated.assigned_pickup_delivery_person,
              assigned_driver: updated.assigned_driver,
              status_updated_at: updated.status_updated_at,
              status_updated_by: updated.status_updated_by,
              activity_history: updated.activity_history,
              payment_received_at: updated.payment_received_at,
              payment_received_by: updated.payment_received_by,
              collection_at: updated.collection_at,
              collected_by_person: updated.collected_by_person,
              items: updated.items,
              garment_inspections: updated.garment_inspections || updated.inspections,
            }).catch((e) => console.warn('Supabase SideEdit update note:', e));
          }
        }}
      />

      {/* ── Status Column Click Side Panel (Order Details, Activity History, Payment Info, Collection Info) ── */}
      <OrderStatusSidePanel
        isOpen={Boolean(statusPanelOrder)}
        order={statusPanelOrder}
        activeTab={statusPanelTab}
        onTabChange={setStatusPanelTab}
        onClose={() => setStatusPanelOrder(null)}
        currencySymbol={currencySymbol}
      />

      {/* ── Standalone Quick View Order Modal (without opening Edit) ── */}
      <ViewOrderModal
        isOpen={Boolean(viewOrderTarget)}
        order={viewOrderTarget}
        onClose={() => setViewOrderTarget(null)}
        onOpenEdit={(ordToEdit) => {
          setViewOrderTarget(null);
          handleOpenEditModal(ordToEdit);
        }}
        currencySymbol={currencySymbol}
        showToast={showToast}
      />

      {/* ── POS Thermal Receipt & Invoice Print Dialog ── */}
      <ThermalReceiptModal
        isOpen={Boolean(receiptOrderTarget)}
        order={receiptOrderTarget}
        onClose={() => setReceiptOrderTarget(null)}
      />

      {/* ── POS Services Breakdown Popover & Mobile Bottom Sheet Portal ── */}
      <ServicesPopoverPortal
        popoverData={activeServicesPopover}
        popoverRef={servicesPopoverRef}
        onClose={() => setActiveServicesPopover(null)}
      />

      {/* ── UPI Payment QR Code Modal in Inline Order Edit ── */}
      {showEditQRModal && editFormData && typeof document !== 'undefined' && createPortal(
        <div className="pos-held-modal-backdrop" style={{ zIndex: 11000 }} onClick={() => setShowEditQRModal(false)}>
          <div
            className="pos-dialog-modal pos-qr-dialog-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pos-dialog-header">
              <div className="pos-dialog-title">
                <span style={{ fontSize: '18px' }}>📱</span>
                <span>UPI Payment QR Code</span>
              </div>
              <button
                type="button"
                className="pos-dialog-close-btn"
                onClick={() => setShowEditQRModal(false)}
                title="Close QR"
              >
                ✕
              </button>
            </div>

            <div className="pos-qr-order-banner">
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#38bdf8' }}>
                #{editingOrderRecord?.order_number || editingOrderRecord?.order_id || editingOrderRecord?.id || 'ORDER'}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary, #94a3b8)', marginTop: '2px' }}>
                {editFormData.customer_name || 'Customer'}
              </div>
              <div style={{ marginTop: '8px', fontSize: '24px', fontWeight: 800, color: '#10b981' }}>
                {currencySymbol}{(() => {
                  const due = Math.max(0, editCartGrandTotal - Number(editFormData.advance_paid || 0));
                  return (due > 0 ? due : editCartGrandTotal).toFixed(2);
                })()}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary, #94a3b8)', marginTop: '2px' }}>
                Scan to Pay via any UPI App
              </div>
            </div>

            <div className="pos-qr-image-wrapper">
              <img
                src="/sample-qr.png"
                alt="UPI Payment QR Code"
                className="pos-qr-image"
              />
            </div>

            <div className="pos-qr-apps-badge">
              <span>Google Pay</span>
              <span>•</span>
              <span>PhonePe</span>
              <span>•</span>
              <span>Paytm</span>
              <span>•</span>
              <span>BHIM UPI</span>
            </div>

            <div style={{ display: 'flex', gap: '8px', marginTop: '16px' }}>
              <button
                type="button"
                className="pos-btn-secondary"
                style={{ flex: 1, padding: '9px 14px', borderRadius: '8px', fontSize: '13px', cursor: 'pointer' }}
                onClick={() => setShowEditQRModal(false)}
              >
                Close
              </button>
              <button
                type="button"
                style={{
                  flex: 1.2,
                  padding: '9px 14px',
                  borderRadius: '8px',
                  fontSize: '13px',
                  fontWeight: 700,
                  background: '#10b981',
                  color: '#ffffff',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  boxShadow: '0 2px 6px rgba(16, 185, 129, 0.3)'
                }}
                onClick={() => {
                  setEditFormData({
                    ...editFormData,
                    payment_status: 'Paid',
                    payment_method: 'UPI / QR Code',
                    advance_paid: editCartGrandTotal,
                  });
                  setShowEditQRModal(false);
                  showToast?.('✓ Payment received via QR & marked as Fully Paid!');
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                <span>Mark Paid via QR</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
