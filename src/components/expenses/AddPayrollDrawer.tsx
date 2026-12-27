import React from "react";
import { useTranslation } from "react-i18next";
import AppAutocomplete from "../../components/ui/AppAutocomplete";
import {
  Box,
  Button,
  CircularProgress,
  Divider,
  Drawer,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import AccountBalanceWalletOutlined from "@mui/icons-material/AccountBalanceWalletOutlined";
import CreditCardOutlined from "@mui/icons-material/CreditCardOutlined";
import { useNotification } from "@refinedev/core";
import { PayrollTransactionsService, paidOnToIso } from "../../services/payroll-transactions";
import { PAYROLL_KIND_OPTIONS, type PayrollTransaction, type PayrollFormValues } from "../../pages/expenses/types";
import { useEmployees } from "../../hooks/useEmployees";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import dayjs from "dayjs";
import { nowInBranch } from "../../utility/branchTime";
import { useBranchCurrency } from "../../hooks/useBranchCurrency";

type AddPayrollDrawerProps = {
  open: boolean;
  onClose: () => void;
  onCreated?: (record: PayrollTransaction) => void;
};

const defaultValues: PayrollFormValues = {
  employee_id: null,
  kind: null,
  affects_month: "",
  paid_on: "",
  name: "",
  cash_amount: 0,
  cashless_amount: 0,
  comment: ""
};

export const AddPayrollDrawer: React.FC<AddPayrollDrawerProps> = ({ open, onClose, onCreated }) => {
  const { t } = useTranslation();
  const { suffix } = useBranchCurrency();
  const { open: notify } = useNotification();
  const [values, setValues] = React.useState<PayrollFormValues>(defaultValues);
  const [busy, setBusy] = React.useState(false);
  const [touched, setTouched] = React.useState(false);
  const { employees, loading: loadingEmployees } = useEmployees(open);

  React.useEffect(() => {
    // Даты ставим при открытии: страница может быть открыта со вчерашнего дня
    if (open) {
      const now = nowInBranch();
      setValues({ ...defaultValues, affects_month: now.format("YYYY-MM"), paid_on: now.format("YYYY-MM-DD") });
      setBusy(false);
      setTouched(false);
    }
  }, [open]);

  const computeTotal = () => (Number(values.cash_amount) || 0) + (Number(values.cashless_amount) || 0);

  const commentMissing = values.kind === "penalty" && !values.comment?.trim();
  const isValid = !!values.employee_id && !!values.kind && !!values.affects_month && !commentMissing;

  const handleSubmit = async () => {
    setTouched(true);
    if (!isValid) {
      notify?.({ type: "error", message: t("expenses.fillRequiredFields") });
      return;
    }
    setBusy(true);
    try {
      const created = await PayrollTransactionsService.create({
        employee_id: values.employee_id!,
        kind: values.kind!,
        affects_month: values.affects_month,
        created_at: paidOnToIso(values.paid_on),
        name: values.name?.trim() || null,
        cash_amount: Number(values.cash_amount) || 0,
        cashless_amount: Number(values.cashless_amount) || 0,
        comment: values.comment?.trim() || null
});
      if (onCreated) onCreated(created);
      notify?.({ type: "success", message: t("expenses.transactionAdded") });
      onClose();
    } catch (e) {
      notify?.({ type: "error", message: t("expenses.createTransactionError"), description: e instanceof Error ? e.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={busy ? undefined : onClose}
      PaperProps={{ sx: { width: { xs: 320, sm: 480, md: 520 }, maxWidth: "100vw", display: "flex", flexDirection: "column" } }}
    >
      <Box sx={{ width: 1, height: "100%", display: "flex", flexDirection: "column" }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, py: 1 }}>
          <Typography variant="h6">{t("expenses.addPayrollTransaction")}</Typography>
          <IconButton onClick={busy ? undefined : onClose}><CloseOutlined /></IconButton>
        </Box>
        <Divider />
        <Box sx={{ p: 2, flex: 1, overflowY: "auto", scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" } }}>
          <Stack spacing={3}>
            {/* Сотрудник */}
            <Stack spacing={0.5}>
              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>{t("expenses.employeeRequired")}</Typography>
              <AppAutocomplete
                options={employees}
                loading={loadingEmployees}
                getOptionLabel={(o) => o.specialization ? `${o.full_name} — ${o.specialization}` : o.full_name}
                isOptionEqualToValue={(o, v) => o.id === v.id}
                value={employees.find((e) => e.id === values.employee_id) || null}
                onChange={(_, v) => {
                  const kindLabel = values.kind ? t(`expenses.payrollKind.${values.kind}`) : "";
                  const empName = v?.full_name ?? "";
                  setValues((s) => ({
                    ...s,
                    employee_id: v?.id || null,
                    name: kindLabel && empName && !s.name.trim() ? `${kindLabel} - ${empName}` : s.name
}));
                }}
                renderInput={(params) => (
                  <TextField {...params} placeholder={t("expenses.selectEmployee")} fullWidth
                    error={touched && !values.employee_id}
                    helperText={touched && !values.employee_id ? t("common.requiredField") : ""} />
                )}
                noOptionsText={t("expenses.noEmployees")}
              />
            </Stack>

            {/* Тип */}
            <Stack spacing={0.5}>
              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>{t("expenses.typeRequired")}</Typography>
              <TextField
                select fullWidth
                value={values.kind ?? ""}
                onChange={(e) => {
                  const newKind = e.target.value as any || null;
                  const kindLabel = newKind ? t(`expenses.payrollKind.${newKind}`) : "";
                  const emp = employees.find((e) => e.id === values.employee_id);
                  setValues((s) => ({
                    ...s,
                    kind: newKind,
                    name: kindLabel && emp?.full_name && !s.name.trim() ? `${kindLabel} - ${emp.full_name}` : s.name
}));
                }}
                error={touched && !values.kind}
                helperText={touched && !values.kind ? t("common.requiredField") : values.kind === "debt" ? t("expenses.debtHint") : ""}
              >
                <MenuItem value="" disabled><em>{t("expenses.selectType")}</em></MenuItem>
                {PAYROLL_KIND_OPTIONS.map((o) => (
                  <MenuItem key={o.value} value={o.value}>{t(`expenses.payrollKind.${o.value}`)}</MenuItem>
                ))}
              </TextField>
            </Stack>

            {/* Месяц */}
            <Stack spacing={0.5}>
              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>{t("expenses.accountingMonthRequired")}</Typography>
              <DatePicker
                views={["year", "month"]}
                openTo="month"
                value={values.affects_month ? dayjs(values.affects_month + "-01") : null}
                onChange={(val) => setValues((s) => ({ ...s, affects_month: val ? val.format("YYYY-MM") : "" }))}
                slotProps={{
                  textField: {
                    fullWidth: true,
                    error: touched && !values.affects_month,
                    helperText: touched && !values.affects_month ? t("common.requiredField") : ""
}
}}
              />
            </Stack>

            {/* Дата проведения: по ней запись попадает в сводку дня и кассу */}
            <Stack spacing={0.5}>
              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>{t("expenses.paymentDate")}</Typography>
              <DatePicker
                format="DD.MM.YYYY"
                disableFuture
                value={values.paid_on ? dayjs(values.paid_on) : null}
                onChange={(val) => setValues((s) => ({ ...s, paid_on: val?.isValid() ? val.format("YYYY-MM-DD") : "" }))}
                slotProps={{ textField: { fullWidth: true, helperText: t("expenses.paymentDateHint") } }}
              />
            </Stack>

            {/* Название (опционально) */}
            <Stack spacing={0.5}>
              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>{t("expenses.name")}</Typography>
              <TextField value={values.name} onChange={(e) => setValues((s) => ({ ...s, name: e.target.value }))}
                fullWidth placeholder={t("expenses.namePlaceholderExample")} />
            </Stack>

            {/* Суммы */}
            <Paper elevation={0} sx={{ p: 2.5, bgcolor: (t) => alpha(t.palette.primary.main, 0.04), border: "1px solid", borderColor: "divider", borderRadius: 2 }}>
              <Stack spacing={2}>
                <Stack direction="row" spacing={2}>
                  <Stack flex={1} spacing={0.5}>
                    <Typography variant="caption" color="text.secondary" display="block">{t("expenses.cashAmount")}</Typography>
                    <Stack direction="row" alignItems="center" sx={{ border: "1px solid", borderColor: "divider", borderRadius: 1, bgcolor: "background.paper" }}>
                      <Box px={1}><AccountBalanceWalletOutlined color="action" fontSize="small" /></Box>
                      <TextField variant="standard" fullWidth type="number" value={values.cash_amount || ""}
                        onChange={(e) => setValues((s) => ({ ...s, cash_amount: Number(e.target.value) || 0 }))}
                        InputProps={{ disableUnderline: true }}
                        sx={{ py: 0.5, "& input[type=number]": { MozAppearance: "textfield" }, "& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button": { WebkitAppearance: "none" } }}
                        placeholder="0" />
                    </Stack>
                  </Stack>
                  <Stack flex={1} spacing={0.5}>
                    <Typography variant="caption" color="text.secondary" display="block">{t("expenses.cashlessAmount")}</Typography>
                    <Stack direction="row" alignItems="center" sx={{ border: "1px solid", borderColor: "divider", borderRadius: 1, bgcolor: "background.paper" }}>
                      <Box px={1}><CreditCardOutlined color="action" fontSize="small" /></Box>
                      <TextField variant="standard" fullWidth type="number" value={values.cashless_amount || ""}
                        onChange={(e) => setValues((s) => ({ ...s, cashless_amount: Number(e.target.value) || 0 }))}
                        InputProps={{ disableUnderline: true }}
                        sx={{ py: 0.5, "& input[type=number]": { MozAppearance: "textfield" }, "& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button": { WebkitAppearance: "none" } }}
                        placeholder="0" />
                    </Stack>
                  </Stack>
                </Stack>
                <Divider />
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="body2" color="text.secondary" fontWeight={600}>{t("expenses.total")}</Typography>
                  <Typography variant="h5" fontWeight={700} color="success.main">
                    {new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(computeTotal()) + " " + suffix}
                  </Typography>
                </Stack>
              </Stack>
            </Paper>

            {/* Комментарий */}
            <Stack spacing={0.5}>
              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>{t("expenses.comment")}</Typography>
              <TextField value={values.comment || ""} onChange={(e) => setValues((s) => ({ ...s, comment: e.target.value }))}
                fullWidth multiline rows={3}
                placeholder={values.kind === "penalty" ? t("expenses.penaltyCommentRequired") : t("expenses.addCommentOptional")}
                error={touched && commentMissing}
                helperText={touched && commentMissing ? t("expenses.penaltyCommentRequired") : ""} />
            </Stack>
          </Stack>
        </Box>
        <Box sx={{ p: 2, borderTop: 1, borderColor: "divider", bgcolor: "background.paper" }}>
          <Stack direction="row" gap={1} justifyContent="flex-end">
            <Button onClick={onClose} disabled={busy}>{t("common.cancel")}</Button>
            <Button variant="contained" onClick={handleSubmit} disabled={busy}>
              {busy ? <Stack direction="row" alignItems="center" spacing={1}><CircularProgress size={18} /><span>{t("common.saving")}</span></Stack> : t("common.save")}
            </Button>
          </Stack>
        </Box>
      </Box>
    </Drawer>
  );
};

export default AddPayrollDrawer;
