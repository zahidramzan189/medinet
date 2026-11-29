"use client";
import { ProfileView, SettingsView } from "@/features/account/shared";
export default function P() { return <><ProfileView title="Courier profile" /><div className="mt-10"><SettingsView allowDeactivate={false} /></div></>; }
