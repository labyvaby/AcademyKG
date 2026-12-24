import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
    Box,
    useMediaQuery,
    useTheme,
    Paper,
    Typography,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    alpha,
    CircularProgress,
    Skeleton,
    Button,
    Tooltip,
} from "@mui/material";
import { useNotification } from "@refinedev/core";
import ReportProblemIcon from '@mui/icons-material/ReportProblem';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import PrintOutlined from '@mui/icons-material/PrintOutlined';
import RuleOutlined from '@mui/icons-material/RuleOutlined';

import { PageHeader, MonthNavigation, ReportBranchSelect } from "../../components/ui";
import { usePageTitle } from "../../hooks/usePageTitle";
import { usePermissions } from "../../hooks/usePermissions";
import { useAvailableReportMonths } from "../../hooks/useAvailableReportMonths";
import { getPayrollReport } from "../../services/reports";
import { PayrollReportResponse, PayrollGroup } from "../../types/reports";
import { useReportBranchScope, useReportCurrency } from "../../hooks/useReportBranchScope";
import dayjs from "dayjs";
import SalaryReportRow from "./components/SalaryReportRow";
import DailySummaryDialog from "./components/DailySummaryDialog";
import DailyAdvancesDebtsDialog from "./components/DailyAdvancesDebtsDialog";
import DailyLessonsDialog from "./components/DailyLessonsDialog";
import ReconciliationDialog from "./components/ReconciliationDialog";

// Гармоничная палитра
const C = {
    day: '#3B82F6',
    advance: '#F59E0B',
    payout: '#10B981',
    deduction: '#EF4444',
    net: '#0EA5E9',
};

const toNumber = (value: number | string | null | undefined): number => {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) ? parsed : 0;
};

const normalizePayrollReport = (report: PayrollReportResponse | null | undefined): PayrollReportResponse | null => {
    if (!report) return null;

    return {
        ...report,
        groups: Array.isArray(report.groups)
            ? report.groups.map((group) => ({
                ...group,
                rows: Array.isArray(group.rows)
                    ? group.rows.map((row) => ({
                        ...row,
                        dayHours: toNumber(row.dayHours),
                        paidAppointmentsCount: toNumber(row.paidAppointmentsCount),
                        distributedAppointmentsCount: toNumber(row.distributedAppointmentsCount),
                        advancesSum: toNumber(row.advancesSum),
                        payoutsSum: toNumber(row.payoutsSum),
                        deductionsSum: toNumber(row.deductionsSum),
                        expensesSum: toNumber(row.expensesSum),
                        grossEarnings: toNumber(row.grossEarnings),
                        netSalary: toNumber(row.netSalary),
                        percentSum: toNumber(row.percentSum),
                        fixedSum: toNumber(row.fixedSum),
                    }))
                    : [],
                totals: {
                    ...group.totals,
                    advancesSum: toNumber(group.totals?.advancesSum),
                    payoutsSum: toNumber(group.totals?.payoutsSum),
                    deductionsSum: toNumber(group.totals?.deductionsSum),
                    expensesSum: toNumber(group.totals?.expensesSum),
                    grossEarnings: toNumber(group.totals?.grossEarnings),
                    netSalary: toNumber(group.totals?.netSalary),
                },
            }))
            : [],
        totals: {
            ...report.totals,
            advancesSum: toNumber(report.totals?.advancesSum),
            payoutsSum: toNumber(report.totals?.payoutsSum),
            deductionsSum: toNumber(report.totals?.deductionsSum),
            expensesSum: toNumber(report.totals?.expensesSum),
            grossEarnings: toNumber(report.totals?.grossEarnings),
            netSalary: toNumber(report.totals?.netSalary),
        },
        summary: {
            ...report.summary,
            warningsCount: toNumber(report.summary?.warningsCount),
            openShiftsCount: toNumber(report.summary?.openShiftsCount),
            paidOutCount: toNumber(report.summary?.paidOutCount),
        },
    };
};

const SalaryReportsPage: React.FC = () => {
    const { t } = useTranslation();
    usePageTitle(t("menu.salaryReports"));
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down("lg"));
    const { open: notify } = useNotification();
    const { loading: permissionsLoading } = usePermissions();
    const { branchId, ready: branchReady } = useReportBranchScope();
    const { format: formatKGS, currency: branchCurrency } = useReportCurrency();


    // State
    const [selectedDate, setSelectedDate] = useState<string>(dayjs().format('YYYY-MM-DD'));
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [reportData, setReportData] = useState<PayrollReportResponse | null>(null);
    const [dailySummaryOpen, setDailySummaryOpen] = useState(false);
    const [advancesDebtsOpen, setAdvancesDebtsOpen] = useState(false);
    const [dailyLessonsOpen, setDailyLessonsOpen] = useState(false);
    const [reconciliationOpen, setReconciliationOpen] = useState(false);
    const activeMonths = useAvailableReportMonths("payrollMonths");
    const month = useMemo(() => dayjs(selectedDate).format('YYYY-MM'), [selectedDate]);
    const branchKey = branchId ?? "all";
    const scopeKey = `${branchKey}:${month}`;
    const [loadedScopeKey, setLoadedScopeKey] = useState<string | null>(null);

    const fetchData = useCallback(async (signal?: AbortSignal) => {
        if (permissionsLoading || !branchReady) return;

        try {
            setLoading(true);
            setError(null);
            setLoadedScopeKey(null);
            setReportData(null);
            const res = await getPayrollReport(month, branchId, undefined, signal);
            if (signal?.aborted) return;
            if (res?.data) {
                setReportData(normalizePayrollReport(res.data));
                setLoadedScopeKey(scopeKey);
            }
        } catch (e: any) {
            if (signal?.aborted) return;
            console.error(e);
            const message = e?.message || t("salaryReports.loadError");
            setError(message);
            setLoadedScopeKey(null);
            notify?.({ type: "error", message });
        } finally {
            if (!signal?.aborted) setLoading(false);
        }
    }, [month, notify, permissionsLoading, scopeKey, branchId, branchReady, t]);

    useEffect(() => {
        const controller = new AbortController();
        void fetchData(controller.signal);
        return () => controller.abort();
    }, [fetchData]);

    useEffect(() => {
        if (!activeMonths || activeMonths.size === 0) return;
        if (activeMonths.has(month)) return;

        const todayMonth = dayjs().format("YYYY-MM");
        const fallbackMonth = activeMonths.has(todayMonth)
            ? todayMonth
            : Array.from(activeMonths).sort((a, b) => a.localeCompare(b)).at(-1);

        if (fallbackMonth) {
            setSelectedDate(`${fallbackMonth}-01`);
        }
    }, [activeMonths, month]);

    if (permissionsLoading) return (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 10 }}><CircularProgress /></Box>
    );

    const visibleReportData = loadedScopeKey === scopeKey ? reportData : null;
    const effectiveLoading = loading || (!error && loadedScopeKey !== scopeKey);
    const { groups = [], totals = {} as PayrollReportResponse["totals"], summary = {} as PayrollReportResponse["summary"] } = visibleReportData || {};
    const netSalaryTotal = Number(totals.netSalary ?? 0);

    const monthLabel = month;

    const exportCSV = () => {
        const BOM = '\uFEFF';
        const lines: string[] = [];
        lines.push([
            'Сотрудник',
            'Группа',
            'День (ч)',
            'Оплаченные приемы',
            '% ЗП',
            'Оклад',
            'Авансы',
            'Выплаты',
            'Удержания',
            'Всего списано',
            'К выплате',
        ].join(';'));
        groups.forEach((group: PayrollGroup) => {
            group.rows.forEach((row) => {
                lines.push([
                    row.fullName,
                    group.title,
                    row.dayHours ?? 0,
                    row.paidAppointmentsCount ?? 0,
                    row.percentSum ?? 0,
                    row.fixedSum ?? 0,
                    row.advancesSum ?? 0,
                    row.payoutsSum ?? 0,
                    row.deductionsSum ?? 0,
                    row.expensesSum ?? 0,
                    row.netSalary ?? 0,
                ].join(';'));
            });
        });
        lines.push([
            'ИТОГО',
            '',
            '',
            '',
            '',
            '',
            '',
            totals.advancesSum || 0,
            totals.payoutsSum || 0,
            totals.deductionsSum || 0,
            totals.expensesSum || 0,
            totals.netSalary || 0,
        ].join(';'));
        const csv = BOM + lines.join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `salary-report-${monthLabel}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <Box
            sx={{
                height: { xs: "calc(100dvh - 56px)", md: "calc(100vh - 64px)" },
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
            }}
        >
            <PageHeader
                title={t("salaryReports.headerTitle")}
                showTitle={false}
                showSearch={false}
                dateNavigation={<MonthNavigation date={selectedDate} setDate={setSelectedDate} activeMonths={activeMonths} />}
            />

            <Box sx={(theme) => ({
                px: theme.appLayout.page.paddingX,
                pb: theme.appLayout.page.paddingY,
                pt: 2,
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                overflowY: 'auto',
                WebkitOverflowScrolling: "touch",
                minHeight: 0
            })}>
                <Stack spacing={{ xs: 2, md: 3 }} sx={{ display: 'flex', flexDirection: 'column' }}>

                    {/* Действия отчёта */}
                    <Stack direction="row" spacing={1.5} justifyContent="flex-end" alignItems="center" flexWrap="wrap" useFlexGap sx={{ px: 0.5 }}>
                        <ReportBranchSelect />
                        <Button
                            variant="outlined"
                            size="small"
                            startIcon={<FileDownloadOutlined />}
                            onClick={() => setAdvancesDebtsOpen(true)}
                        >
                            {t("salaryReports.advancesAndDebts")}
                        </Button>
                        <Button
                            variant="outlined"
                            size="small"
                            startIcon={<PrintOutlined />}
                            onClick={() => setDailySummaryOpen(true)}
                        >
                            {t("salaryReports.daySummary")}
                        </Button>
                        <Button
                            variant="outlined"
                            size="small"
                            startIcon={<PrintOutlined />}
                            onClick={() => setDailyLessonsOpen(true)}
                        >
                            {t("salaryReports.dailyLessons")}
                        </Button>
                        <Button
                            variant="outlined"
                            size="small"
                            startIcon={<RuleOutlined />}
                            onClick={() => setReconciliationOpen(true)}
                        >
                            {t("salaryReports.reconciliation.title")}
                        </Button>
                    </Stack>

                    {/* Summary Indicators */}
                    <Stack direction="row" spacing={1} justifyContent="center" alignItems="center" flexWrap="wrap" useFlexGap sx={{ px: 0.5 }}>
                        {[
                            { icon: <ReportProblemIcon sx={{ fontSize: { xs: '0.85rem', md: '1.2rem' } }} />, color: C.advance, value: summary.warningsCount || 0, label: t("salaryReports.warningsShort") },
                            { icon: <AccessTimeIcon sx={{ fontSize: { xs: '0.85rem', md: '1.2rem' } }} />, color: C.day, value: summary.openShiftsCount || 0, label: t("salaryReports.openShiftsShort") },
                            { icon: <CheckCircleOutlineIcon sx={{ fontSize: { xs: '0.85rem', md: '1.2rem' } }} />, color: C.payout, value: summary.paidOutCount || 0, label: t("salaryReports.paidOut") },
                            { icon: <Typography fontWeight={800} sx={{ fontSize: { xs: '0.55rem', md: '0.72rem' }, lineHeight: 1 }}>{branchCurrency || 'KGS'}</Typography>, color: C.net, value: formatKGS(netSalaryTotal), label: t("salaryReports.toPayout") },
                        ].map((item, i) => (
                            <Stack key={i} direction="row" spacing={1} alignItems="center" sx={{ minWidth: { xs: 110, md: 160 }, bgcolor: alpha(item.color, 0.05), border: `1px solid ${alpha(item.color, 0.15)}`, borderRadius: 1.5, px: { xs: 1, md: 2 }, py: { xs: 0.75, md: 1.25 } }}>
                                <Box sx={{ color: item.color, display: 'flex', flexShrink: 0 }}>{item.icon}</Box>
                                <Box sx={{ minWidth: 0 }}>
                                    <Typography fontWeight={800} sx={{ fontSize: { xs: '0.85rem', md: '1.1rem' }, lineHeight: 1.1, color: i === 3 ? item.color : 'text.primary' }}>{item.value}</Typography>
                                    <Typography color="text.disabled" sx={{ fontSize: { xs: '0.6rem', md: '0.72rem' }, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</Typography>
                                </Box>
                            </Stack>
                        ))}
                    </Stack>

                    {error && !loading ? (
                        <Paper
                            variant="outlined"
                            sx={{
                                p: 3,
                                borderRadius: 3,
                                borderColor: "error.main",
                                bgcolor: alpha(theme.palette.error.main, 0.05),
                            }}
                        >
                            <Typography variant="h6" color="error.main" sx={{ fontWeight: 700, mb: 1 }}>
                                {t("salaryReports.loadFailed")}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                {error}
                            </Typography>
                        </Paper>
                    ) : effectiveLoading ? (
                        <Stack spacing={2}>
                            {Array.from({ length: 3 }).map((_, i) => (
                                <Skeleton key={i} variant="rectangular" height={200} sx={{ borderRadius: 3 }} />
                            ))}
                        </Stack>
                    ) : groups.length === 0 ? (
                        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 200 }}>
                            <Typography color="text.secondary">{t("salaryReports.noDataForMonth")}</Typography>
                        </Box>
                    ) : (
                        groups.map((group: PayrollGroup) => (
                            <Box key={group.key}>
                                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1, px: 0.5, pr: { xs: 1, md: 1.5 } }}>
                                    <Typography variant="subtitle2" fontWeight={800} sx={{ color: C.net, fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                                        {group.title}
                                    </Typography>
                                    <Typography variant="caption" color="text.disabled" fontWeight={600}>
                                        {t("common.total")}: <Box component="span" sx={{ color: C.net, fontWeight: 800 }}>{formatKGS(group.totals.netSalary)}</Box>
                                    </Typography>
                                </Stack>
                                {isMobile ? (
                                    <Stack spacing={1}>
                                        {group.rows.map((row) => (
                                            <SalaryReportRow key={row.employeeId} row={row} isMobile month={month} />
                                        ))}
                                    </Stack>
                                ) : (
                                    <TableContainer
                                        component={Paper}
                                        variant="outlined"
                                        sx={{
                                            borderRadius: 2,
                                            borderColor: alpha(theme.palette.divider, 0.6),
                                            overflowX: 'auto',
                                            WebkitOverflowScrolling: 'touch',
                                        }}
                                    >
                                        {/*
                                          Шапка таблицы (11 колонок) и строки сотрудника (11 ячеек)
                                          были согласованы, но строка ИТОГО ранее имела colSpan={7}
                                          + 5 ячеек = 12 — браузер растягивал таблицу до 12 колонок,
                                          создавая «пустой хвост» справа и сдвигая значения totals
                                          на одну колонку. Сейчас: colSpan={6} (Сотрудник..Оклад) +
                                          5 ячеек = 11, выровнено по шапке.
                                          tableLayout:'fixed' + явные ширины делают сетку
                                          предсказуемой и стабильной при любом контенте.
                                        */}
                                        <Table size="small" sx={{ tableLayout: 'fixed', minWidth: 1100, '& th, & td': { whiteSpace: 'nowrap' } }}>
                                            <TableHead>
                                                <TableRow sx={{ bgcolor: '#E6E6FA' }}>
                                                    <TableCell sx={{ width: 240, fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: 0.4, color: 'text.secondary', pl: 1.5 }}>{t("common.employee")}</TableCell>
                                                    <TableCell align="center" sx={{ width: 70, fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: 0.4, color: C.day }}>{t("salaryReports.hoursShort")}</TableCell>
                                                    <TableCell align="center" sx={{ width: 80, fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: 0.4, color: 'text.secondary' }}>{t("salaryReports.appointmentsShort")}</TableCell>
                                                    <TableCell align="center" sx={{ width: 90, fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: 0.4, color: C.day }}>{t("salaryReports.distributedShort")}</TableCell>
                                                    <TableCell align="right" sx={{ width: 90, fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: 0.4, color: 'text.secondary' }}>{t("salaryReports.salaryPercentShort")}</TableCell>
                                                    <TableCell align="right" sx={{ width: 90, fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: 0.4, color: 'text.secondary' }}>{t("salaryReports.fixedSalaryShort")}</TableCell>
                                                    <TableCell align="right" sx={{ width: 100, fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: 0.4, color: C.advance }}>{t("salaryReports.advanceShort")}</TableCell>
                                                    <TableCell align="right" sx={{ width: 110, fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: 0.4, color: C.payout }}>{t("salaryReports.payoutsShort")}</TableCell>
                                                    <TableCell align="right" sx={{ width: 95, fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: 0.4, color: C.deduction }}>{t("salaryReports.deductionsShort")}</TableCell>
                                                    <TableCell align="right" sx={{ width: 100, fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: 0.4, color: 'text.secondary' }}>{t("salaryReports.writtenOffShort")}</TableCell>
                                                    <TableCell align="right" sx={{ width: 115, fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: 0.4, color: C.net }}>{t("salaryReports.toPayout")}</TableCell>
                                                </TableRow>
                                            </TableHead>
                                            <TableBody>
                                                {group.rows.map((row) => (
                                                    <SalaryReportRow key={row.employeeId} row={row} month={month} />
                                                ))}
                                                <TableRow sx={{ bgcolor: alpha(C.net, 0.04), '& td': { borderTop: `1px solid ${alpha(C.net, 0.15)}` } }}>
                                                    <TableCell colSpan={6} sx={{ fontWeight: 800, fontSize: '0.75rem', color: 'text.secondary', pl: 1.5 }}>{t("reports.totalCaps")} {group.title.toUpperCase()}</TableCell>
                                                    <TableCell align="right" sx={{ fontWeight: 800, color: C.advance }}>{formatKGS(group.totals.advancesSum)}</TableCell>
                                                    <TableCell align="right" sx={{ fontWeight: 800, color: C.payout }}>{formatKGS(group.totals.payoutsSum)}</TableCell>
                                                    <TableCell align="right" sx={{ fontWeight: 800, color: C.deduction }}>{formatKGS(group.totals.deductionsSum)}</TableCell>
                                                    <TableCell align="right" sx={{ fontWeight: 800 }}>{formatKGS(group.totals.expensesSum)}</TableCell>
                                                    <TableCell align="right" sx={{ fontWeight: 800, color: C.net }}>{formatKGS(group.totals.netSalary)}</TableCell>
                                                </TableRow>
                                            </TableBody>
                                        </Table>
                                    </TableContainer>
                                )}
                            </Box>
                        ))
                    )}

                    {/* Overall Totals */}
                    {!effectiveLoading && visibleReportData && (
                        <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: alpha(C.net, 0.04), borderColor: alpha(C.net, 0.2) }}>
                            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} gap={2}>
                                <Typography variant="subtitle2" fontWeight={800} color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.72rem' }}>
                                    {t("salaryReports.overallTotal")}
                                </Typography>
                                <Stack direction="row" spacing={3} flexWrap="wrap" useFlexGap alignItems="flex-end">
                                    <Box textAlign="right">
                                        <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mb: 0.1 }}>{t("salaryReports.grossSalary")}</Typography>
                                        <Typography variant="body1" fontWeight={700}>{formatKGS(totals.grossEarnings)}</Typography>
                                    </Box>
                                    <Box textAlign="right">
                                        <Typography variant="caption" sx={{ color: C.advance, display: 'block', mb: 0.1 }}>{t("salaryReports.advances")}</Typography>
                                        <Typography variant="body1" fontWeight={700} sx={{ color: C.advance }}>{formatKGS(totals.advancesSum)}</Typography>
                                    </Box>
                                    <Box textAlign="right">
                                        <Typography variant="caption" sx={{ color: C.payout, display: 'block', mb: 0.1 }}>{t("salaryReports.payouts")}</Typography>
                                        <Typography variant="body1" fontWeight={700} sx={{ color: C.payout }}>{formatKGS(totals.payoutsSum)}</Typography>
                                    </Box>
                                    <Box textAlign="right">
                                        <Typography variant="caption" sx={{ color: C.deduction, display: 'block', mb: 0.1 }}>{t("salaryReports.deductions")}</Typography>
                                        <Typography variant="body1" fontWeight={700} sx={{ color: C.deduction }}>{formatKGS(totals.deductionsSum)}</Typography>
                                    </Box>
                                    <Box textAlign="right">
                                        <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mb: 0.1 }}>{t("salaryReports.totalWrittenOff")}</Typography>
                                        <Typography variant="body1" fontWeight={700}>{formatKGS(totals.expensesSum)}</Typography>
                                    </Box>
                                    <Box textAlign="right" sx={{ pl: 2, borderLeft: `2px solid ${alpha(C.net, 0.3)}` }}>
                                        <Typography variant="caption" sx={{ color: C.net, display: 'block', mb: 0.1 }}>{t("salaryReports.toPayout")}</Typography>
                                        <Typography variant="h6" fontWeight={900} sx={{ color: C.net }}>{formatKGS(netSalaryTotal)}</Typography>
                                    </Box>
                                </Stack>
                            </Stack>
                        </Paper>
                    )}
                </Stack>

                <DailySummaryDialog
                    open={dailySummaryOpen}
                    onClose={() => setDailySummaryOpen(false)}
                    initialDate={selectedDate}
                />
                <DailyAdvancesDebtsDialog
                    open={advancesDebtsOpen}
                    onClose={() => setAdvancesDebtsOpen(false)}
                    initialDate={selectedDate}
                />
                <ReconciliationDialog open={reconciliationOpen} onClose={() => setReconciliationOpen(false)} />
                <DailyLessonsDialog
                    open={dailyLessonsOpen}
                    onClose={() => setDailyLessonsOpen(false)}
                    initialDate={selectedDate}
                />
            </Box>
        </Box>
    );
};

export default SalaryReportsPage;
