import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/rest";

export async function POST(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin.response) return admin.response;

  revalidateTag("home-page-data", { expire: 0 });
  revalidateTag("products-filter-chrome", { expire: 0 });

  return NextResponse.json({ revalidated: true });
}
