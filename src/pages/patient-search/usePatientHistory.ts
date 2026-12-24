/**
 * usePatientHistory.ts
 * Загружает и кэширует историю приемов выбранного клиента через REST API.
 */

import React from "react";
import { fetchAllPages } from "../../utility/pagination";
import type { HistoryRow, Patient } from "../../types/models";

type HistoryCache = { ts: number; items: HistoryRow[] };

// Кэш в памяти вкладки, а не в localStorage: полная история каждого открытого
// клиента копилась там без удаления и переполняла квоту браузера — после этого
// не сохранялись токены, и вход переставал работать.
const HISTORY_CACHE_TTL_MS = 5 * 60 * 1000;
const HISTORY_CACHE_MAX_ENTRIES = 30;
const historyCache = new Map<string, HistoryCache>();

function readHistoryCache(id: string): HistoryRow[] | null {
  const entry = historyCache.get(id);
  if (!entry) return null;
  if (Date.now() - entry.ts >= HISTORY_CACHE_TTL_MS) {
    historyCache.delete(id);
    return null;
  }
  return entry.items;
}

function writeHistoryCache(id: string, items: HistoryRow[]) {
  historyCache.delete(id); // переставляем в конец — Map хранит порядок вставки
  historyCache.set(id, { ts: Date.now(), items });
  while (historyCache.size > HISTORY_CACHE_MAX_ENTRIES) {
    const oldest = historyCache.keys().next().value;
    if (oldest === undefined) break;
    historyCache.delete(oldest);
  }
}

/** Сбросить кэш истории всех клиентов (например после удаления приёма). */
export function clearPatientHistoryCache() {
  historyCache.clear();
}

function mapAppointmentToHistoryRow(r: any): HistoryRow {
  const servicesArr: any[] = Array.isArray(r.services) ? r.services : [];
  const patientNested = r.patient ?? null;
  const patientName =
    r.patientName ??
    r.patient_name ??
    patientNested?.fullName ??
    patientNested?.full_name ??
    "";
  const doctorName =
    r.doctorName ??
    r.doctor_name ??
    servicesArr[0]?.performer?.fullName ??
    servicesArr[0]?.performer?.full_name ??
    "";
  const serviceNames = servicesArr
    .map((s: any) => s.sellableItem?.displayName ?? s.sellableItem?.name ?? "")
    .filter(Boolean)
    .join(", ");
  const singleServiceId = servicesArr.length === 1
    ? String(servicesArr[0]?.sellableItem?.id ?? servicesArr[0]?.sellableItem ?? "")
    : "";

  return {
    ...r,
    ID: String(r.id ?? ""),
    "Дата и время": r.appointmentAt ?? r.appointment_at ?? "",
    "Доктор ФИО": doctorName || undefined,
    "Пациент ФИО": patientName || undefined,
    Услуга: serviceNames || r.serviceNames || r.service_names || undefined,
    "Услуга ID": singleServiceId || undefined,
    Статус: r.status ?? undefined,
    Стоимость: r.total != null ? Number(r.total) : r.totalAmount != null ? Number(r.totalAmount) : undefined,
    "Итого, сом": r.total != null ? Number(r.total) : r.totalAmount != null ? Number(r.totalAmount) : undefined,
    "Жалобы при обращении": r.complaints ?? undefined,
    "Жалобы (врач)": undefined,
    "Комментарий администратора": r.adminComment ?? r.admin_comment ?? undefined,
  };
}

export function usePatientHistory(selected: Patient | null) {
  const [history, setHistory] = React.useState<HistoryRow[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [tick, setTick] = React.useState(0);
  const ctrlRef = React.useRef<AbortController | null>(null);
  const selectedId = String(selected?.id ?? "").trim();

  const invalidate = React.useCallback(() => {
    if (!selectedId) return;
    historyCache.delete(selectedId);
  }, [selectedId]);

  const reload = React.useCallback(() => {
    setTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    const prev = ctrlRef.current;
    if (prev) prev.abort();

    // При смене клиента сразу очищаем чужую историю и сбрасываем состояние.
    setHistory([]);
    setErrorMsg(null);

    if (!selectedId) {
      setLoading(false);
      return;
    }

    const ctrl = new AbortController();
    ctrlRef.current = ctrl;

    (async () => {
      try {
        setLoading(true);
        setErrorMsg(null);

        // Сначала кэш (5 минут)
        const cached = readHistoryCache(selectedId);
        if (cached) {
          setHistory(cached);
          setLoading(false);
          return;
        }

        // Load from REST API. Передаём signal — при быстром переключении
        // карточек клиентов прежний запрос отменяется штатно (AbortError),
        // а не «зависает» и не всплывает ошибкой.
        const rows = await fetchAllPages<any>(
          `/api/v1/appointments/?patient=${selectedId}&ordering=-appointmentAt`,
          { signal: ctrl.signal }
        );

        if (ctrl.signal.aborted) return;

        const hist: HistoryRow[] = rows
          .map(mapAppointmentToHistoryRow)
          .filter((r) => r["Дата и время"]);

        setHistory(hist);

        writeHistoryCache(selectedId, hist);
      } catch (e: any) {
        if (ctrl.signal.aborted || e?.name === "AbortError") return;
        console.error("usePatientHistory error:", e);
        setErrorMsg(e?.message ?? String(e));
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    })();

    return () => {
      if (ctrlRef.current === ctrl) ctrlRef.current.abort();
    };
  }, [selectedId, tick]);

  return {
    history,
    loading,
    errorMsg,
    invalidate,
    reload,
  };
}
