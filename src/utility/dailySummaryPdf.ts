/**
 * «Сводка дня» — PDF-генератор (A4 портрет, одна страница), html2pdf.js.
 * Структура 1:1 с образцом-фото (photo_2026-05-20_17-34-15.jpg):
 * таблица «строка = значение», секции-заголовки, красные/синие смысловые строки.
 *
 * Данные собирает services/dailySummary.ts (assembleDailySummary).
 * Поля-пробелы (АФК/ЛФК/перерасчёт/спецы) пока приходят нулями — см. backend ТЗ.
 */
import html2pdf from "html2pdf.js";
import type { DailySummaryData } from "../services/dailySummary";

// Число с разделителями тысяч (для счётчиков — занятия/дети/специалисты).
const fmt = (v: number): string =>
    new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(v || 0);

const RED = "#c0182b";
const BLUE = "#1340b0";

const escapeHtml = (s: string): string =>
    String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

// Строка «лейбл | значение». color — для смысловых (красный/синий).
const row = (label: string, value: string, color?: string): string => {
    const c = color ? `color:${color};` : "";
    return `<tr>
      <td style="border:1px solid #000;padding:1.4mm 3mm;font-size:10pt;font-weight:700;${c}">${escapeHtml(label)}</td>
      <td style="border:1px solid #000;padding:1.4mm 3mm;font-size:10pt;font-weight:700;text-align:right;white-space:nowrap;${c}">${escapeHtml(value)}</td>
    </tr>`;
};

// Секция-заголовок на всю ширину.
const section = (title: string): string =>
    `<tr><td colspan="2" style="border:1px solid #000;padding:1.1mm 3mm;font-size:10pt;font-weight:800;text-align:center;background:#f0f0f0;">${escapeHtml(title)}</td></tr>`;

const buildHtml = (d: DailySummaryData, currencySuffix: string): string => {
    // Денежное значение с валютой филиала («10 000 сум»); счётчики — через fmt().
    const money = (v: number): string => `${fmt(v)} ${currencySuffix}`;
    return `
    <div style="width:190mm;margin:0 auto;padding:6mm;font-family:Arial, sans-serif;color:#000;box-sizing:border-box;">
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;">
        <colgroup><col style="width:62%"/><col style="width:38%"/></colgroup>

        <!-- Шапка -->
        <tr><td colspan="2" style="border:1px solid #000;padding:2mm;font-size:13pt;font-weight:800;text-align:center;">${escapeHtml(d.brandName)}</td></tr>
        <tr><td colspan="2" style="border:1px solid #000;padding:1.5mm;font-size:11pt;font-weight:700;text-align:center;">${escapeHtml(d.weekdayLabel)} ${d.weekOfMonth}-неделя</td></tr>
        <tr><td colspan="2" style="border:1px solid #000;padding:1.5mm;font-size:11pt;font-weight:700;text-align:center;">${escapeHtml(d.periodTo)}</td></tr>

        <!-- Приход -->
        ${row("Приход АФК", money(d.incomeAfk))}
        ${row("Приход", money(d.income))}
        ${row("Иглотерапия", money(d.acupuncture))}

        <!-- Расходы -->
        ${section("Расходы")}
        ${row("Итого расходы", money(d.expensesToday))}
        ${row(`Итоги расходов за период ${d.periodFrom} по ${d.periodTo}`, money(d.expensesPeriod), RED)}
        ${row("Наличка за прошлый день", money(d.cashPrevDay), RED)}
        ${row("Итого наличка за сегодня", money(d.cashToday), RED)}
        ${row(`Итого наличка с ${d.periodFrom} по ${d.periodTo}`, money(d.cashPeriod), RED)}

        <!-- Ответственный (секция опускается, если ответственный не выбран:
             без responsibleEmployee в запросе бэк отдаёт нули, и секция с ФИО
             выглядела бы как «у человека нет расходов») -->
        ${d.responsibleName ? `
        ${section(d.responsibleName)}
        ${row("Итого расходы на сегодня", money(d.personExpensesToday))}
        ${row(`Итого расходы с ${d.periodFrom} по ${d.periodTo}`, money(d.personExpensesPeriod))}` : ""}

        <!-- Авансы -->
        ${section("Авансы")}
        ${row("за сегодня", money(d.advancesToday), BLUE)}
        ${row(`Итого с ${d.periodFrom} по ${d.periodTo}`, money(d.advancesPeriod), BLUE)}

        <!-- Долги детей -->
        ${section("Долги детей")}
        ${row("за сегодня", money(d.childDebtToday))}
        ${row(`Итого с ${d.periodFrom} по ${d.periodTo}`, money(d.childDebtPeriod))}

        <!-- Долги детей сотрудников: удержаны из зарплаты родителя -->
        ${section("Долги детей сотрудников (удержано из зарплаты)")}
        ${row("за сегодня", money(d.employeeChildDebtToday))}
        ${row(`Итого с ${d.periodFrom} по ${d.periodTo}`, money(d.employeeChildDebtPeriod))}

        <!-- Долги руководителей: только запись, не возвращаются и не удерживаются -->
        ${section("Долги руководителей (только запись)")}
        ${row("за сегодня", money(d.managerDebtToday))}
        ${row(`Итого с ${d.periodFrom} по ${d.periodTo}`, money(d.managerDebtPeriod))}
        ${row("Фактическая наличка", money(d.factualCash), BLUE)}

        <!-- Счётчики (без валюты) -->
        ${row("Количество занятий", fmt(d.lessonsCount))}
        ${row(`Количество посещений с ${d.periodFrom} по ${d.periodTo}`, fmt(d.visitsCount))}
        ${row(`Общее количество детей с ${d.periodFrom} по ${d.periodTo}`, fmt(d.childrenCount))}
        ${row("Количество специалистов", `${fmt(d.specialistsCount)} (чел)`)}
        ${row("Количество оплат за АФК на сегодня", fmt(d.afkPaymentsToday))}
        ${row(`Количество оплат за ЛФК с ${d.periodFrom} по ${d.periodTo}`, fmt(d.lfkPaymentsCount))}
        ${row("Перерасчет", fmt(d.lfkRecalcCount))}
        ${row(`Итого штрафов с ${d.periodFrom} по ${d.periodTo}`, money(d.penaltiesPeriod))}
      </table>
    </div>`;
};

export const generateDailySummaryPDF = async (data: DailySummaryData, currencySuffix = "сом"): Promise<Blob> => {
    const container = document.createElement("div");
    container.innerHTML = buildHtml(data, currencySuffix);
    // ВАЖНО: контейнер добавляем в поток БЕЗ позиционирования. Любая попытка
    // увести его за экран (position:fixed;left:-10000px) ломает html2canvas —
    // он клонирует документ и снимает только видимую область, элемент в неё не
    // попадает → пустой холст и PDF ~3 КБ (регрессия 5ebf3d2). Ценой короткого
    // мигания таблицы внизу страницы получаем гарантированно непустой рендер.
    container.style.cssText = "width:210mm;background:#fff;";
    document.body.appendChild(container);

    try {
        const blob = await html2pdf()
            .set({
                margin: [0, 0, 0, 0],
                filename: `svodka_${data.date}.pdf`,
                image: { type: "jpeg", quality: 0.98 },
                html2canvas: { scale: 2 },
                jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
            })
            .from(container)
            .output("blob");
        return blob as Blob;
    } finally {
        document.body.removeChild(container);
    }
};
