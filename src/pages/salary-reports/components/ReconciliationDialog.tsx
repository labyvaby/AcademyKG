import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    Dialog,
    DialogTitle,
    DialogContent,
    Button,
    IconButton,
    Stack,
    Typography,
    Box,
    Chip,
    Paper,
    TextField,
    CircularProgress,
    Alert,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import dayjs from "dayjs";

import { getReconciliation } from "../../../services/reports";
import { useReportBranchScope, useReportCurrency } from "../../../hooks/useReportBranchScope";
import type { ReconciliationCheck, ReconciliationReason, ReconciliationResponse } from "../../../types/reports";

const K = "salaryReports.reconciliation";
const STATUS_COLOR = { ok: "success", explained: "info", problem: "error" } as const;
const SCOPE_LABEL = { day: "day", month_to_date: "month", payroll_month: "payrollMonth" } as const;

type Money = (value: number | string) => string;

const ReasonRow: React.FC<{ reason: ReconciliationReason; money: Money }> = ({ reason, money }) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const hidden = reason.count - reason.items.length;

    return (
        <Box>
            <Stack direction="row" spacing={1} justifyContent="space-between" alignItems="baseline">
                <Typography variant="body2" color={reason.isProblem ? "error.main" : "text.secondary"}>
                    {t(`${K}.reasons.${reason.key}`, { defaultValue: reason.key })}
                    {reason.items.length > 0 && (
                        <>
                            {" · "}{t(`${K}.count`, { count: reason.count })}{" "}
                            <Button size="small" onClick={() => setOpen((v) => !v)} aria-expanded={open} sx={{ minWidth: 0, p: 0, px: 0.5, textTransform: "none" }}>
                                {t(open ? `${K}.hideItems` : `${K}.showItems`)}
                            </Button>
                        </>
                    )}
                </Typography>
                <Typography variant="body2" sx={{ whiteSpace: "nowrap", fontWeight: 600 }}>{money(reason.amount)}</Typography>
            </Stack>
            {open && (
                <Box sx={{ pl: 1.5, my: 0.5, borderLeft: "2px solid", borderColor: "divider" }}>
                    {reason.items.map((item, i) => (
                        <Stack key={i} direction="row" spacing={1} justifyContent="space-between">
                            <Typography variant="caption">{item.date ? `${dayjs(item.date).format("DD.MM")} · ` : ""}{item.label}</Typography>
                            <Typography variant="caption" sx={{ whiteSpace: "nowrap" }}>{money(item.amount)}</Typography>
                        </Stack>
                    ))}
                    {hidden > 0 && <Typography variant="caption" color="text.secondary">{t(`${K}.more`, { count: hidden })}</Typography>}
                </Box>
            )}
        </Box>
    );
};

const CheckCard: React.FC<{ check: ReconciliationCheck; money: Money }> = ({ check, money }) => {
    const { t } = useTranslation();
    const name = `${K}.checks.${check.key}`;

    return (
        <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                <Typography variant="subtitle2" fontWeight={700}>{t(`${name}.title`, { defaultValue: check.key })}</Typography>
                <Chip size="small" color={STATUS_COLOR[check.status]} variant={check.status === "problem" ? "filled" : "outlined"} label={t(`${K}.${check.status}`)} />
            </Stack>
            <Typography variant="body2" color="text.secondary">
                {t(`${name}.left`)}: <b>{money(check.leftTotal)}</b> · {t(`${name}.right`)}: <b>{money(check.rightTotal)}</b>
                {Number(check.difference) !== 0 && <> · {t(`${K}.difference`)}: <b>{money(check.difference)}</b></>}
            </Typography>
            {(check.reasons.length > 0 || Number(check.unexplained) !== 0) && (
                <Stack spacing={0.25} sx={{ mt: 1 }}>
                    {check.reasons.map((reason) => <ReasonRow key={reason.key} reason={reason} money={money} />)}
                    {Number(check.unexplained) !== 0 && (
                        <Stack direction="row" justifyContent="space-between">
                            <Typography variant="body2" color="error.main" fontWeight={700}>{t(`${K}.unexplained`)}</Typography>
                            <Typography variant="body2" color="error.main" fontWeight={700}>{money(check.unexplained)}</Typography>
                        </Stack>
                    )}
                </Stack>
            )}
        </Paper>
    );
};

interface ReconciliationDialogProps {
    open: boolean;
    onClose: () => void;
}

const ReconciliationDialog: React.FC<ReconciliationDialogProps> = ({ open, onClose }) => {
    const { t } = useTranslation();
    const { branch } = useReportBranchScope();
    const { format } = useReportCurrency();
    const branchId = branch?.id;

    const [date, setDate] = useState<string>(dayjs().format("YYYY-MM-DD"));
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [data, setData] = useState<ReconciliationResponse | null>(null);

    useEffect(() => {
        if (!open) return;
        setData(null);
        setError(null);
        setLoading(false);
        if (!branchId) {
            setError(t("salaryReports.selectSpecificBranchReport"));
            return;
        }
        if (!date || !dayjs(date).isValid()) {
            setError(t("salaryReports.specifyReportDate"));
            return;
        }
        if (dayjs(date).isAfter(dayjs(), "day")) {
            setError(t("salaryReports.futureDateReportError"));
            return;
        }
        const controller = new AbortController();
        setLoading(true);
        getReconciliation(branchId, date, controller.signal)
            .then((res) => { if (!controller.signal.aborted) setData(res.data); })
            .catch((e) => { if (!controller.signal.aborted) setError(e?.message || t("salaryReports.loadError")); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [open, branchId, date, t]);

    return (
        <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
            <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pr: 1 }}>
                <Box>
                    <Typography variant="subtitle1" fontWeight={800}>{t(`${K}.title`)}</Typography>
                    <Typography variant="caption" color="text.secondary">{branch?.brandName || branch?.name}</Typography>
                </Box>
                <IconButton onClick={onClose} size="small" aria-label={t("common.close")}>
                    <CloseIcon fontSize="small" />
                </IconButton>
            </DialogTitle>

            <DialogContent dividers>
                <Stack spacing={2}>
                    <Typography variant="body2" color="text.secondary">{t(`${K}.hint`)}</Typography>
                    <TextField
                        label={t("reports.date")}
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        size="small"
                        InputLabelProps={{ shrink: true }}
                        inputProps={{ max: dayjs().format("YYYY-MM-DD") }}
                        sx={{ maxWidth: 220 }}
                    />

                    {error && <Alert severity="error" variant="outlined">{error}</Alert>}
                    {loading && <Box sx={{ textAlign: "center", py: 4 }}><CircularProgress /></Box>}

                    {data && (
                        <Alert severity={data.totals.problem > 0 ? "warning" : "success"}>
                            {data.totals.problem > 0
                                ? t(`${K}.hasProblems`, { count: data.totals.problem })
                                : t(`${K}.allGood`)}
                        </Alert>
                    )}
                    {data?.scopes.map((scope) => (
                        <Stack key={scope.key} spacing={1}>
                            <Typography variant="subtitle1" fontWeight={800}>
                                {t(`${K}.${SCOPE_LABEL[scope.key]}`)}{" "}
                                <Typography component="span" variant="caption" color="text.secondary">
                                    {scope.dateFrom === scope.dateTo
                                        ? dayjs(scope.dateFrom).format("DD.MM.YYYY")
                                        : `${dayjs(scope.dateFrom).format("DD.MM")} – ${dayjs(scope.dateTo).format("DD.MM.YYYY")}`}
                                </Typography>
                            </Typography>
                            {scope.checks.map((check) => <CheckCard key={check.key} check={check} money={format} />)}
                        </Stack>
                    ))}
                </Stack>
            </DialogContent>
        </Dialog>
    );
};

export default ReconciliationDialog;
