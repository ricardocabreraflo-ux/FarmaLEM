"use client";

import { useRouter } from "next/navigation";

export function AguinaldoDaysControl({ days }: { days: number }) {
  const router = useRouter();

  return (
    <form
      className="flex items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const value = new FormData(e.currentTarget).get("diasAguinaldo");
        router.push(`/admin/vacaciones?diasAguinaldo=${value}`);
      }}
    >
      <label className="block text-[0.85rem] font-semibold text-admin-ink">
        Días de aguinaldo a pagar
        <input
          type="number"
          name="diasAguinaldo"
          min="1"
          step="0.5"
          defaultValue={days}
          className="mt-1.5 w-28 rounded-lg border border-admin-border bg-admin-input-bg px-3 py-2 text-admin-ink outline-none focus-visible:outline-2 focus-visible:outline-admin-primary"
        />
      </label>
      <button type="submit" className="rounded-full border border-admin-border px-5 py-2.5 text-[0.85rem] font-semibold text-admin-ink">
        Aplicar
      </button>
    </form>
  );
}
