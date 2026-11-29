"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UserPlus, ArrowLeft, CheckCircle2, HeartPulse } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { api } from "@/lib/api";

export default function ProfilePage() {
  const [profiles, setProfiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [elderName, setElderName] = useState("");
  const [age, setAge] = useState("70");
  const [preferredLanguage, setPreferredLanguage] = useState("en");
  const [emergencyContact, setEmergencyContact] = useState("112");
  const [baselineConditions, setBaselineConditions] = useState("");

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listProfiles();
      setProfiles(Array.isArray(list) ? list : []);
      setError("");
    } catch (e: any) {
      setProfiles([]);
      setError(e?.message || "Unable to load profiles.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  const handleSelectActive = (id: number) => {
    if (typeof window !== "undefined") {
      localStorage.setItem("swar_active_profile_id", String(id));
    }
    setMessage("Active profile updated for check-ins.");
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!elderName.trim()) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const created = await api.createProfile({
        elder_name: elderName.trim(),
        age: Number(age) || 70,
        preferred_language: preferredLanguage,
        emergency_contact: emergencyContact.trim() || "112",
        baseline_conditions: baselineConditions.trim(),
      });
      if (typeof window !== "undefined" && created?.id) {
        localStorage.setItem("swar_active_profile_id", String(created.id));
      }
      setElderName("");
      setBaselineConditions("");
      setMessage("Profile saved and selected for daily check-ins.");
      await loadProfiles();
    } catch (e: any) {
      setError(e?.message || "Could not create profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-5xl space-y-6 px-4 pt-8 pb-12 sm:px-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Elder Profiles</h1>
            <p className="text-sm text-slate-600">
              Add or select a family member profile for daily voice check-ins and care alerts.
            </p>
          </div>
          <Link href="/" className="secondary text-xs sm:text-sm">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Check-In
          </Link>
        </div>

        {message && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{message}</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleCreate} className="glass-card space-y-4 p-6 lg:col-span-6">
            <div className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-indigo-600" />
              <h2 className="text-lg font-bold text-slate-900">Add Elder Profile</h2>
            </div>

            <div>
              <label htmlFor="elderName">Elder Name</label>
              <input
                id="elderName"
                value={elderName}
                onChange={(e) => setElderName(e.target.value)}
                placeholder="e.g. Amma / Grandpa"
                className="w-full"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="age">Age</label>
                <input
                  id="age"
                  type="number"
                  min={40}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full"
                />
              </div>

              <div>
                <label htmlFor="lang">Preferred Language</label>
                <select
                  id="lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                  className="w-full"
                >
                  <option value="en">English</option>
                  <option value="te">Telugu</option>
                  <option value="ta">Tamil</option>
                  <option value="hi">Hindi</option>
                  <option value="kn">Kannada</option>
                  <option value="ml">Malayalam</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="emergency">Emergency Contact</label>
              <input
                id="emergency"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="112 or family phone"
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor="conditions">Baseline Conditions</label>
              <input
                id="conditions"
                value={baselineConditions}
                onChange={(e) => setBaselineConditions(e.target.value)}
                placeholder="e.g. Hypertension, Type 2 Diabetes"
                className="w-full"
              />
            </div>

            <button type="submit" disabled={saving || !elderName.trim()} className="primary w-full">
              {saving ? "Saving..." : "Save & Select Profile"}
            </button>
          </form>

          <section className="glass-card space-y-3 p-6 lg:col-span-6">
            <div className="flex items-center gap-2">
              <HeartPulse className="h-5 w-5 text-emerald-600" />
              <h2 className="text-lg font-bold text-slate-900">Saved Profiles</h2>
            </div>

            {loading ? (
              <p className="text-sm text-slate-500">Loading profiles...</p>
            ) : profiles.length === 0 ? (
              <p className="text-sm text-slate-500">
                No profiles found yet. Create one on the left to begin check-ins.
              </p>
            ) : (
              <div className="space-y-2.5">
                {profiles.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 p-3.5"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {p.elder_name} ({p.age}y)
                      </div>
                      <div className="text-xs text-slate-500">
                        Emergency: {p.emergency_contact || "112"}
                        {p.baseline_conditions ? ` · ${p.baseline_conditions}` : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectActive(p.id)}
                      className="secondary text-xs"
                    >
                      Use Profile
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
