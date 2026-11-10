import type { Metadata } from "next";
import { MyProfile } from "@/components/my-profile";

export const metadata: Metadata = { title: "Mi perfil y mis ofertas", robots: { index: false } };

export default function MyProfilePage() {
  return <MyProfile />;
}
