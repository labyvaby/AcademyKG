import { apiFetch } from "../utility/apiClient";
import type { EmployeesRow } from "../pages/expenses/types";

type ApiEmployee = {
  id: string;
  fullName?: string;
  full_name?: string;
  nickname?: string;
  photoUrl?: string | null;
  photo_url?: string | null;
  specializations?: { id: string; name: string }[];
  services?: string[];
  // Новый API отдаёт role объектом { id, name } (name — slug), старый — строкой.
  role?: string | { id?: string; name?: string } | null;
  userEmail?: string | null;
  user_email?: string | null;
  userPhoneNumber?: string | null;
  user_phone_number?: string | null;
};

const toRow = (d: ApiEmployee): EmployeesRow => {
  const specializationNames = d.specializations
    ?.map((s) => typeof s === "string" ? s : (s as any)?.name ?? "")
    .filter(Boolean) ?? [];
  // role может прийти строкой (старый API) или объектом { name } (новый, name=slug).
  const role =
    typeof d.role === "string"
      ? d.role
      : d.role && typeof d.role === "object"
        ? d.role.name ?? undefined
        : undefined;
  return {
    id: d.id,
    full_name: d.fullName ?? d.full_name ?? "Без имени",
    nickname: d.nickname ?? undefined,
    avatar_url: d.photoUrl ?? d.photo_url ?? undefined,
    specialization: specializationNames[0] ?? role ?? undefined,
    specializationNames,
    serviceIds: d.services ?? [],
    user_email: d.userEmail ?? d.user_email ?? null,
    user_phone_number: d.userPhoneNumber ?? d.user_phone_number ?? null,
    role,
  };
};

const fetchEmployeesBase = async (branchId?: string): Promise<ApiEmployee[]> => {
  try {
    const branchParam = branchId ? `&branch=${branchId}` : "";
    // Без pageSize сервер отдаёт первые 20 сотрудников — списки (аванс, зарплата)
    // обрывались на середине алфавита. Берём максимальную страницу и дочитываем остальные.
    const PAGE_SIZE = 500;
    const all: ApiEmployee[] = [];
    for (let page = 1; page <= 20; page++) {
      const res: any = await apiFetch(
        `/api/v1/employees/?status=active${branchParam}&pageSize=${PAGE_SIZE}&page=${page}`,
      );
      // Handle nesting if API returns { data: { results: [...] } }
      let results = res?.data?.results ?? res?.results;
      if (!results && res?.data && Array.isArray(res.data)) {
          results = res.data;
      }
      const chunk: ApiEmployee[] = results ?? [];
      all.push(...chunk);
      const hasNext = Boolean(res?.data?.next ?? res?.next);
      if (!hasNext || chunk.length < PAGE_SIZE) break;
    }
    return all;
  } catch (err) {
    console.error("apiFetch fetchEmployeesBase error:", err);
    throw err;
  }
};

export const fetchEmployees = async (branchId?: string): Promise<EmployeesRow[]> => {
  try {
    const data = await fetchEmployeesBase(branchId);
    return data.map(toRow);
  } catch (e) {
    console.error("fetchEmployees failed", e);
    return [];
  }
};

export const fetchMedicalStaff = async (): Promise<EmployeesRow[]> => {
  try {
    const data = await fetchEmployeesBase();
    return data.map(toRow);
  } catch (e) {
    console.error("fetchMedicalStaff failed", e);
    return [];
  }
};

