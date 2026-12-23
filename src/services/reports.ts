import { apiFetch } from "../utility/apiClient";
import {
    FinancialReportResponse,
    PayrollReportResponse,
    ExpensesMonthlyReportResponse,
    AvailableMonthsResponse,
    SpecialistPayslipResponse,
    DailySummaryResponse,
    DailyLessonsResponse,
    ReconciliationResponse,
    PeriodHalf,
    Envelope,
} from "../types/reports";

export const getFinancialReport = async (
    month: string,
    branch?: string,
    organization?: string,
    signal?: AbortSignal,
): Promise<Envelope<FinancialReportResponse>> => {
    const params = new URLSearchParams({ month });
    if (branch) params.append("branch", branch);
    if (organization) params.append("organization", organization);

    return apiFetch<Envelope<FinancialReportResponse>>(
        `/api/v1/reports/financial-monthly/?${params.toString()}`,
        { signal },
    );
};

export const getPayrollReport = async (
    month: string,
    branch?: string,
    organization?: string,
    signal?: AbortSignal,
): Promise<Envelope<PayrollReportResponse>> => {
    const params = new URLSearchParams({ month });
    if (branch) params.append("branch", branch);
    if (organization) params.append("organization", organization);

    return apiFetch<Envelope<PayrollReportResponse>>(
        `/api/v1/reports/payroll-monthly/?${params.toString()}`,
        { signal },
    );
};

export const getExpensesMonthlyReport = async (
    month: string,
    branch?: string,
    organization?: string,
    signal?: AbortSignal,
): Promise<Envelope<ExpensesMonthlyReportResponse>> => {
    const params = new URLSearchParams({ month });
    if (branch) params.append("branch", branch);
    if (organization) params.append("organization", organization);

    return apiFetch<Envelope<ExpensesMonthlyReportResponse>>(
        `/api/v1/reports/expenses-monthly/?${params.toString()}`,
        { signal },
    );
};

export const getSpecialistPayslip = async (
    employeeId: string,
    month: string,                  // YYYY-MM
    periodHalf?: PeriodHalf,        // "first" | "second"; пусто = весь месяц
    branch?: string,
    organization?: string,
    signal?: AbortSignal,
): Promise<Envelope<SpecialistPayslipResponse>> => {
    const params = new URLSearchParams({
        employee: employeeId,
        month,
    });
    if (periodHalf) params.append("periodHalf", periodHalf);
    if (branch) params.append("branch", branch);
    if (organization) params.append("organization", organization);

    return apiFetch<Envelope<SpecialistPayslipResponse>>(
        `/api/v1/reports/specialist-payslip/?${params.toString()}`,
        { signal },
    );
};

// Сводка дня: единый ендпоинт, отдаёт блоки day / monthToDate / cashPosition.
// branch ОБЯЗАТЕЛЕН. responsibleEmployee (UUID) опц. — включает расходы сотрудника
// и вычитает их в actualCash.
export const getDailySummary = async (
    branch: string,                 // UUID, обязателен
    date: string,                   // YYYY-MM-DD
    responsibleEmployee?: string,   // UUID
    signal?: AbortSignal,
): Promise<Envelope<DailySummaryResponse>> => {
    const params = new URLSearchParams({ branch, date });
    if (responsibleEmployee) params.append("responsibleEmployee", responsibleEmployee);

    return apiFetch<Envelope<DailySummaryResponse>>(
        `/api/v1/reports/daily-summary/?${params.toString()}`,
        { signal },
    );
};

// Занятия за день: отдельный отчёт детализации приёмов по услугам + блок АФК.
// branch и date ОБЯЗАТЕЛЬНЫ. Контракт — docs/backend-requests-2026-06-15.md.
export const getDailyLessons = async (
    branch: string,                 // UUID, обязателен
    date: string,                   // YYYY-MM-DD
    signal?: AbortSignal,
): Promise<Envelope<DailyLessonsResponse>> => {
    const params = new URLSearchParams({ branch, date });

    return apiFetch<Envelope<DailyLessonsResponse>>(
        `/api/v1/reports/daily-lessons/?${params.toString()}`,
        { signal },
    );
};

// Сверка отчётов между собой; branch и date обязательны.
export const getReconciliation = async (
    branch: string,
    date: string,                   // YYYY-MM-DD
    signal?: AbortSignal,
): Promise<Envelope<ReconciliationResponse>> => {
    const params = new URLSearchParams({ branch, date });

    return apiFetch<Envelope<ReconciliationResponse>>(
        `/api/v1/reports/reconciliation/?${params.toString()}`,
        { signal },
    );
};

export const getAvailableMonths = async (
    branch?: string,
    organization?: string,
    signal?: AbortSignal,
): Promise<Envelope<AvailableMonthsResponse>> => {
    const params = new URLSearchParams();
    if (branch) params.append("branch", branch);
    if (organization) params.append("organization", organization);
    const query = params.toString();

    return apiFetch<Envelope<AvailableMonthsResponse>>(
        `/api/v1/reports/available-months/${query ? `?${query}` : ""}`,
        { signal },
    );
};
