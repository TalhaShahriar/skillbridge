"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function RoleFilterSelect({
  roles,
  selectedRoleId,
}: {
  roles: { id: string; name: string }[];
  selectedRoleId: string | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function handleChange(val: string | null) {
    const next = new URLSearchParams(searchParams.toString());
    if (!val || val === "all") {
      next.delete("roleId");
    } else {
      next.set("roleId", val);
    }
    const qs = next.toString();
    router.replace(qs ? `/dashboard?${qs}` : "/dashboard");
  }

  return (
    <div className="w-full sm:w-64">
      <Select
        value={selectedRoleId ?? "all"}
        items={[
          { value: "all", label: "All roles" },
          ...roles.map((r) => ({ value: r.id, label: r.name })),
        ]}
        onValueChange={(val) => handleChange(val)}
      >
        <SelectTrigger className="w-full">
          <SelectValue placeholder="All roles" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All roles</SelectItem>
          {roles.map((role) => (
            <SelectItem key={role.id} value={role.id}>
              {role.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
