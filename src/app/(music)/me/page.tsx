"use client";
import { useEffect } from "react";
import { useAppSelector } from "@/store/hook";
import ProtectedLayout from "@/components/ProtectedLayout";
import AccountCard from "@/components/AccountPage/AccountPage";
import AccountSkeleton from "@/components/AccountPage/AccountPageSkeleton";
import { ShowerHead } from "lucide-react";

export default function AccountPage() {
  const user = useAppSelector((s) => s.auth.user);

  useEffect(() => {
    document.title = "My Account | WmV";
  }, []);

  return (
    <>
      <ProtectedLayout skeleton={<AccountSkeleton />} showHeader={false}>
        <AccountCard data={user!} />
      </ProtectedLayout>
    </>
  );
}
