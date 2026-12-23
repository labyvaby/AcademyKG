import { useState, useEffect } from "react";
import { apiFetch } from "../utility/apiClient";

/**
 * Месяцы, в которых есть доступные пользователю приёмы. Считает бэкенд: раньше месяцы
 * собирались из одной страницы приёмов (максимум 500 последних) и в списке был только текущий.
 * Возвращает Set<'YYYY-MM'> или null, пока грузится или если запрос не удался
 * (страницы в этом случае показывают все месяцы).
 */
export function useActiveMonths(
    _table: string,
    _dateColumn: string,
    enabled: boolean = true
): Set<string> | null {
    const [activeMonths, setActiveMonths] = useState<Set<string> | null>(null);

    useEffect(() => {
        if (!enabled) {
            setActiveMonths(null);
            return;
        }

        let cancelled = false;

        const fetchMonths = async () => {
            try {
                const res: any = await apiFetch("/api/v1/appointments/months/");
                if (cancelled) return;
                const items = res?.data ?? res;
                const months = new Set<string>(Array.isArray(items) ? items : []);

                setActiveMonths(months);
            } catch (e) {
                console.error('useActiveMonths error:', e);
                if (!cancelled) setActiveMonths(null);
            }
        };

        fetchMonths();
        return () => { cancelled = true; };
    }, [enabled]);

    return activeMonths;
}
