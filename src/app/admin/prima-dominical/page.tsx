import { redirect } from "next/navigation";

/** Se unificó con /admin/vacaciones — este enlace viejo sigue funcionando y manda para allá. */
export default async function PrimaDominicalPage({ searchParams }: { searchParams: Promise<{ inicio?: string }> }) {
  const { inicio } = await searchParams;
  redirect(inicio ? `/admin/vacaciones?inicio=${inicio}` : "/admin/vacaciones");
}
