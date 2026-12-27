import React from "react";
import { useTranslation } from "react-i18next";
import {
  Box,
  Typography,
  Grid,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
} from "@mui/material";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { usePageTitle } from "../../hooks/usePageTitle";

import GroupsOutlined from "@mui/icons-material/GroupsOutlined";
import ViewModuleOutlined from "@mui/icons-material/ViewModuleOutlined";

import EmployeeList from "./components/EmployeeList";
import EmployeeCard from "./components/EmployeeCard";
import AddEmployeeDrawer from "./components/AddEmployeeDrawer";
import EditEmployeeDrawer from "./components/EditEmployeeDrawer";
import EditSalaryRatesDrawer from "./components/EditSalaryRatesDrawer";
import DeleteEmployeeDialog from "./components/DeleteEmployeeDialog";
import StartingPasswordDialog, { type StartingCredentials } from "./components/StartingPasswordDialog";
import { useEmployeesPageState, fetchRoles } from "./hooks/useEmployeesPage";
import { fetchServices, type ServiceRow as ServiceDto } from "../../services/services";
import { AppBottomSheet, PageHeader } from "../../components/ui";
import { usePermissions } from "../../hooks/usePermissions";
import { PERMISSIONS } from "../../constants/permissions";


const EmployeesPage: React.FC = () => {
  const { t } = useTranslation();
  usePageTitle(t("menu.employees"));
  const state = useEmployeesPageState();
  const [credentials, setCredentials] = React.useState<StartingCredentials | null>(null);
  const [isGrouped, setIsGrouped] = React.useState(true);
  const { hasPermission, employeeId, hasRole } = usePermissions();
  const canEditCard = hasPermission(PERMISSIONS.EMPLOYEES_UPDATE);
  // Кассир меняет только ставки: карточка (телефон для входа, роль) ему недоступна
  const canEditRates = hasPermission(PERMISSIONS.SALARY_RULES_UPDATE);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const listRef = React.useRef<HTMLDivElement | null>(null);

  // Загружаем услуги для отображения в карточке
  const [allServices, setAllServices] = React.useState<ServiceDto[]>([]);
  const [roles, setRoles] = React.useState<any[]>([]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [items, roleItems] = await Promise.all([fetchServices(), fetchRoles()]);
        if (!cancelled) {
          setAllServices(items);
          setRoles(roleItems);
        }
      } catch (e) {
        console.error("Fetch error:", e);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <Box
      sx={{
        height: {
          xs: "calc(100dvh - 56px)",
          md: "calc(100dvh - 64px)",
          lg: "100%",
        },
        display: "flex",
        flexDirection: "column",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      {/* --- ШАПКА --- */}
      <PageHeader
        title={t("menu.employees")}
        showTitle={false}
        addButtonText={t("employees.addEmployee")}
        onAdd={hasPermission(PERMISSIONS.EMPLOYEES_CREATE) ? () => state.setAddOpen(true) : undefined}
        showSearch
        searchVal={state.q}
        onSearchChange={(v) => state.setQ(v)}
        actions={
          <ToggleButtonGroup
            size="small"
            value={isGrouped}
            exclusive
            onChange={(_, val) => val !== null && setIsGrouped(val)}
            sx={{
              height: 40,
              bgcolor: "background.paper",
              "& .MuiToggleButton-root": {
                px: 2,
                borderColor: "divider",
                "&.Mui-selected": {
                  bgcolor: "primary.main",
                  color: "white",
                  "&:hover": {
                    bgcolor: "primary.dark",
                  },
                },
              },
            }}
          >
            <Tooltip title={t("employees.groupByRoles")}>
              <ToggleButton value={true}>
                <GroupsOutlined fontSize="small" />
              </ToggleButton>
            </Tooltip>
            <Tooltip title={t("employees.listView")}>
              <ToggleButton value={false}>
                <ViewModuleOutlined fontSize="small" />
              </ToggleButton>
            </Tooltip>
          </ToggleButtonGroup>
        }
      />

      <Box
        sx={(theme) => ({
          px: theme.appLayout.page.paddingX,
          pb: theme.appLayout.page.paddingY,
          flex: 1,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        })}
      >

        {/* --- ГРИД С КОЛОНКАМИ --- */}
        <Grid container spacing={2} sx={{ flex: 1, minHeight: 0, height: 0, overflow: "hidden" }}>

          {/* ЛЕВАЯ КОЛОННА (Список) */}
          <Grid
            item
            xs={12}
            md={6}
            sx={{
              height: "100%",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            {/* Подгрузка следующей страницы: на десктопе скроллится именно этот
                Box (CardContent внутри EmployeeList растянут и не скроллится),
                поэтому onScroll нужен здесь, а не только внутри списка. */}
            <Box
              sx={{ height: "100%", overflowY: "auto", pr: 0.5, WebkitOverflowScrolling: "touch" }}
              onScroll={state.loadMore}
            >
              <EmployeeList
                items={state.filtered}
                onSelect={(e) => state.setDetailsOpen(e)}
                onEdit={canEditCard || canEditRates
                  ? (e) => state.setEditOpen(e)
                  : undefined}
                canEdit={(e) => !hasRole('specialist') || e.id === employeeId}
                onDelete={hasPermission(PERMISSIONS.EMPLOYEES_DELETE) ? (e) => state.setDeleteOpen(e) : undefined}
                listRef={listRef}
                onScroll={state.loadMore}
                loading={state.loading}
                hasMore={state.hasMore}
                loadingMore={state.loadingMore}
                isGrouped={isGrouped}
                roles={roles}
              />
            </Box>
          </Grid>

          {/* ПРАВАЯ КОЛОННА (Карточка) - Скрыта на мобильных */}
          {!isMobile && (
            <Grid
              item
              xs={12}
              md={6}
              sx={{
                height: {
                  md: "100%",
                },
                display: "flex",
                flexDirection: "column",
                overflow: { xs: "visible", md: "hidden" },
              }}
            >
              <Box sx={{ height: "100%", overflowY: "auto", pr: 0.5, WebkitOverflowScrolling: "touch" }}>
                {state.detailsOpen ? (
                  <EmployeeCard emp={state.detailsOpen} allServices={allServices} />
                ) : (
                  <Box
                    sx={{
                      height: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      border: "1px dashed",
                      borderColor: "divider",
                      borderRadius: 1,
                      color: "text.secondary",
                    }}
                  >
                    <Typography>{t("employees.selectEmployeeToView")}</Typography>
                  </Box>
                )}
              </Box>
            </Grid>
          )}
        </Grid>
      </Box>

      {/* --- BOTTOM SHEET (Мобильная карточка) --- */}
      {isMobile && (
        <AppBottomSheet
          open={Boolean(state.detailsOpen)}
          onClose={() => state.setDetailsOpen(null)}
        >
          <Box sx={{ p: 2 }}>
            <EmployeeCard emp={state.detailsOpen} allServices={allServices} />
          </Box>
        </AppBottomSheet>
      )}

      {/* --- ДИАЛОГИ ДЕЙСТВИЙ --- */}
      <AddEmployeeDrawer
        open={state.addOpen}
        onClose={() => state.setAddOpen(false)}
        onCreated={(_rec, created) => {
          state.setAddOpen(false);
          state.reload();
          if (created) setCredentials(created);
        }}
      />
      <StartingPasswordDialog credentials={credentials} onClose={() => setCredentials(null)} />
      <EditEmployeeDrawer
        record={canEditCard ? state.editOpen : null}
        onClose={() => state.setEditOpen(null)}
        onUpdated={(rec, created) => {
          if (created) setCredentials(created);
          state.setItems((pr) => pr.map((x) => (x.id === rec.id ? rec : x)));
          if (state.detailsOpen && state.detailsOpen.id === rec.id) {
            state.setDetailsOpen(rec);
          }
        }}
      />
      <EditSalaryRatesDrawer
        record={!canEditCard && canEditRates ? state.editOpen : null}
        onClose={() => state.setEditOpen(null)}
      />
      <DeleteEmployeeDialog
        record={state.deleteOpen}
        onClose={() => state.setDeleteOpen(null)}
        onDeleted={(id) => state.setItems((pr) => pr.filter((x) => x.id !== id))}
      />
    </Box>
  );
};

export default EmployeesPage;
