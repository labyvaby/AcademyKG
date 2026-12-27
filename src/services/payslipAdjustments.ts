/**
 * Авансы и удержания специалиста для расчётного листа (per-day).
 *
 * Подмешивается в дневные карточки PDF (`specialistPayslipPdf.ts`): под таблицей
 * дня, в который сотрудник взял аванс / получил удержание, рисуется строка
 * «Аванс: 5000 — <примечание>». Примечание = поле `comment` транзакции.
 *
 * День аванса = дата проведения `createdAt`, месяц зарплаты = `affectsMonth`. Они могут
 * не совпадать (аванс за декабрь выдан 3 января): такие записи относим к ближайшей
 * половине месяца, чтобы половины в сумме давали месяц, а месяц — сводку бэка.
 */
import dayjs from "dayjs";
import { apiFetch } from "../utility/apiClient";
import { dayjsBranch } from "../utility/branchTime";

const num = (v: string | number | null | undefined): number => {
    if (v === null || v === undefined) return 0;
    const n = typeof v === "number" ? v : parseFloat(v);
    return Number.isFinite(n) ? n : 0;
};

export interface PayslipAdjustment {
    date: string;       // YYYY-MM-DD (createdAt в TZ Бишкека)
    amount: number;
    note: string;       // comment транзакции
}

export interface DayAdjustments {
    advances: PayslipAdjustment[];
    deductions: PayslipAdjustment[];
}

export interface PayslipAdjustmentsResult {
    byDate: Map<string, DayAdjustments>;   // ключ — YYYY-MM-DD
    advancesTotal: number;
    deductionsTotal: number;
}

type PayrollTxApi = {
    employee?: { id?: string } | string | null;
    kind?: string;
    totalAmount?: string | number;
    comment?: string | null;
    createdAt?: string;
};

const unwrapList = <T>(res: any): T[] => {
    const d = res?.data ?? res;
    if (Array.isArray(d)) return d;
    if (Array.isArray(d?.results)) return d.results;
    return [];
};

const employeeIdOf = (emp: PayrollTxApi["employee"]): string =>
    (typeof emp === "object" && emp ? emp.id : typeof emp === "string" ? emp : "") ?? "";

export interface AssemblePayslipAdjustmentsParams {
    employeeId: string;     // UUID сотрудника
    month: string;          // YYYY-MM (affectsMonth)
    dateFrom: string;       // YYYY-MM-DD — начало периода детализации
    dateTo: string;         // YYYY-MM-DD — конец периода детализации (включительно)
    branchId?: string | null;
    signal?: AbortSignal;
}

export async function assemblePayslipAdjustments(
    p: AssemblePayslipAdjustmentsParams,
): Promise<PayslipAdjustmentsResult> {
    const branchPart = p.branchId ? `&branch=${p.branchId}` : "";
    // employee= как оптимизация; на всякий случай дополнительно фильтруем на фронте.
    const url =
        `/api/v1/payroll-transactions/?affectsMonth=${p.month}` +
        `&employee=${p.employeeId}${branchPart}&pageSize=500`;

    const res = await apiFetch<any>(url, { signal: p.signal });
    const rows = unwrapList<PayrollTxApi>(res);

    const fromStart = p.dateFrom === `${p.month}-01`;
    const toEnd = p.dateTo === dayjs(`${p.month}-01`).endOf("month").format("YYYY-MM-DD");

    const byDate = new Map<string, DayAdjustments>();
    let advancesTotal = 0;
    let deductionsTotal = 0;

    for (const t of rows) {
        if (employeeIdOf(t.employee) !== p.employeeId) continue;
        if (t.kind !== "advance" && t.kind !== "deduction" && t.kind !== "penalty") continue;
        if (!t.createdAt) continue;
        const date = dayjsBranch(t.createdAt).format("YYYY-MM-DD");
        if ((date < p.dateFrom && !fromStart) || (date > p.dateTo && !toEnd)) continue;

        const amount = num(t.totalAmount);
        const entry: PayslipAdjustment = { date, amount, note: [t.kind === "penalty" ? "штраф" : "", (t.comment ?? "").trim()].filter(Boolean).join(": ") };

        let bucket = byDate.get(date);
        if (!bucket) {
            bucket = { advances: [], deductions: [] };
            byDate.set(date, bucket);
        }
        if (t.kind === "advance") {
            bucket.advances.push(entry);
            advancesTotal += amount;
        } else {
            bucket.deductions.push(entry);
            deductionsTotal += amount;
        }
    }

    return { byDate, advancesTotal, deductionsTotal };
}
