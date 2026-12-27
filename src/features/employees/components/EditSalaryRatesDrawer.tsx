import React from "react";
import { useTranslation } from "react-i18next";
import { Alert, CircularProgress, Stack, Typography } from "@mui/material";
import { useNotification } from "@refinedev/core";
import { apiFetch } from "../../../utility/apiClient";
import type { EmployesRow } from "../types";
import DrawerBase from "./DrawerBase";
import SalarySettings from "./SalarySettings";

type Props = {
  record: EmployesRow | null;
  onClose: () => void;
};

/** Только ставки, без карточки: для кассира, у которого нет права менять данные сотрудника. */
const EditSalaryRatesDrawer: React.FC<Props> = ({ record, onClose }) => {
  const { t } = useTranslation();
  const { open: notify } = useNotification();
  const [rules, setRules] = React.useState<any>(null);
  const [loadError, setLoadError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const employeeId = record ? String(record.id) : null;

  React.useEffect(() => {
    setRules(null);
    setLoadError("");
    if (!employeeId) return;
    const controller = new AbortController();
    apiFetch<any>(`/api/v1/employees/${employeeId}/`, { signal: controller.signal })
      .then((res) => {
        const sr = (res?.data ?? res)?.salaryRules;
        setRules({
          fixed_salary: {
            enabled: sr?.fixedSalary?.enabled ?? false,
            monthly_rate: Number(sr?.fixedSalary?.monthlyRate ?? 0),
            day_hourly_rate: Number(sr?.fixedSalary?.dayHourlyRate ?? 0),
            appointment_rate: Number(sr?.fixedSalary?.appointmentRate ?? 0),
          },
          dynamic_rules: (sr?.dynamicRules ?? []).map((r: any, index: number) => ({
            id: `rule-${index}`,
            services: Array.isArray(r.services) ? r.services : [],
            percent: Number(r.percent ?? 0),
            fixed_amount: Number(r.fixedAmount ?? 0),
          })),
        });
      })
      .catch((e) => {
        if (!controller.signal.aborted) setLoadError(e instanceof Error ? e.message : String(e));
      });
    return () => controller.abort();
  }, [employeeId]);

  const handleSubmit = async () => {
    if (!employeeId || !rules) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/employees/${employeeId}/salary-rules/`, {
        method: "PATCH",
        body: JSON.stringify({
          salaryRules: {
            fixedSalary: {
              enabled: rules.fixed_salary?.enabled ?? false,
              monthlyRate: String(rules.fixed_salary?.monthly_rate ?? 0),
              dayHourlyRate: String(rules.fixed_salary?.day_hourly_rate ?? 0),
              appointmentRate: String(rules.fixed_salary?.appointment_rate ?? 0),
            },
            dynamicRules: (rules.dynamic_rules ?? []).map((r: any) => ({
              services: Array.isArray(r.services) ? r.services : [],
              percent: String(r.percent ?? 0),
              fixedAmount: String(r.fixed_amount ?? 0),
            })),
          },
        }),
      });
      notify?.({ type: "success", message: t("employees.ratesSaved") });
      onClose();
    } catch (e) {
      notify?.({ type: "error", message: t("employees.saveChangesError"), description: e instanceof Error ? e.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  return (
    <DrawerBase open={Boolean(record)} title={t("employees.editRates")} onClose={onClose} busy={busy}
      onSubmit={handleSubmit} submitDisabled={!rules}>
      <Stack spacing={2}>
        <Typography fontWeight={600}>{record?.full_name}</Typography>
        {loadError && <Alert severity="error">{loadError}</Alert>}
        {!rules && !loadError && <CircularProgress size={24} />}
        {rules && employeeId && <SalarySettings employeeId={employeeId} initialValue={rules} onChange={setRules} />}
      </Stack>
    </DrawerBase>
  );
};

export default EditSalaryRatesDrawer;
