import { useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator } from "react-native";
import { api } from "../api/client";

type Tab = "clinic" | "doctor";

export default function ClinicSearchScreen({
  onBack,
  onSelectClinic,
  onSelectDoctor,
  onViewClinic,
  onOpenMap,
}: {
  onBack: () => void;
  onSelectClinic: (clinicId: number) => void;
  onSelectDoctor: (doctorId: number) => void;
  onViewClinic: (clinicId: number) => void;
  onOpenMap: () => void;
}) {
  const [tab, setTab] = useState<Tab>("clinic");
  const [q, setQ] = useState("");
  const [clinics, setClinics] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [specializations, setSpecializations] = useState<string[]>([]);
  const [selectedSpec, setSelectedSpec] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/api/search/specializations");
        setSpecializations(data.data || []);
      } catch {}
    })();
  }, []);

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        if (tab === "clinic") {
          const { data } = await api.get(`/api/search/clinics?q=${encodeURIComponent(q)}`);
          setClinics(data.data || []);
        } else {
          const spec = selectedSpec ? `&specialization=${encodeURIComponent(selectedSpec)}` : "";
          const { data } = await api.get(`/api/search/doctors?q=${encodeURIComponent(q)}${spec}`);
          setDoctors(data.data || []);
        }
      } catch {}
      setLoading(false);
    }, 300);
    return () => clearTimeout(t);
  }, [q, tab, selectedSpec]);

  return (
    <View style={{ flex: 1, backgroundColor: "#F9FAFB" }}>
      <View style={{ padding: 16, paddingTop: 50, backgroundColor: "#2563EB" }}>
        <Pressable onPress={onBack}>
          <Text style={{ color: "white", fontWeight: "600" }}>← Back</Text>
        </Pressable>
        <Text style={{ color: "white", fontSize: 22, fontWeight: "700", marginTop: 8 }}>
          Find a Clinic or Doctor
        </Text>
      </View>

      <View style={{ flexDirection: "row", backgroundColor: "white", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" }}>
        <Pressable
          onPress={() => setTab("clinic")}
          style={{
            flex: 1,
            padding: 14,
            alignItems: "center",
            borderBottomWidth: 3,
            borderBottomColor: tab === "clinic" ? "#2563EB" : "transparent",
          }}
        >
          <Text style={{ fontWeight: "700", color: tab === "clinic" ? "#2563EB" : "#6B7280" }}>
            By Clinic
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab("doctor")}
          style={{
            flex: 1,
            padding: 14,
            alignItems: "center",
            borderBottomWidth: 3,
            borderBottomColor: tab === "doctor" ? "#2563EB" : "transparent",
          }}
        >
          <Text style={{ fontWeight: "700", color: tab === "doctor" ? "#2563EB" : "#6B7280" }}>
            By Doctor
          </Text>
        </Pressable>
      </View>

      <View style={{ padding: 16, backgroundColor: "white", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" }}>
        <Pressable
          onPress={onOpenMap}
          style={{
            backgroundColor: "#DBEAFE",
            padding: 12,
            borderRadius: 10,
            alignItems: "center",
            marginBottom: 12,
            flexDirection: "row",
            justifyContent: "center",
            gap: 6,
          }}
        >
          <Text style={{ color: "#1E40AF", fontWeight: "700" }}>🗺️ Show on Map</Text>
        </Pressable>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={tab === "clinic" ? "Search place, clinic name..." : "Search doctor name..."}
          style={{
            backgroundColor: "#F3F4F6",
            padding: 12,
            borderRadius: 10,
            fontSize: 15,
          }}
        />
      </View>

      {tab === "doctor" && specializations.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ maxHeight: 50, backgroundColor: "white", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" }}
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8, gap: 8 }}
        >
          <Pressable
            onPress={() => setSelectedSpec(null)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 6,
              borderRadius: 20,
              backgroundColor: !selectedSpec ? "#2563EB" : "#F3F4F6",
            }}
          >
            <Text style={{ color: !selectedSpec ? "white" : "#374151", fontSize: 13, fontWeight: "600" }}>
              All
            </Text>
          </Pressable>
          {specializations.map((s) => (
            <Pressable
              key={s}
              onPress={() => setSelectedSpec(s === selectedSpec ? null : s)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 6,
                borderRadius: 20,
                backgroundColor: s === selectedSpec ? "#2563EB" : "#F3F4F6",
              }}
            >
              <Text style={{ color: s === selectedSpec ? "white" : "#374151", fontSize: 13, fontWeight: "600" }}>
                {s}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
        {loading && <ActivityIndicator style={{ marginTop: 20 }} />}

        {!loading && tab === "clinic" && clinics.length === 0 && (
          <Text style={{ color: "#6B7280", textAlign: "center", marginTop: 20 }}>
            No clinics found.
          </Text>
        )}

        {!loading && tab === "clinic" && clinics.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => onSelectClinic(c.id)}
            style={{
              backgroundColor: "white",
              padding: 16,
              borderRadius: 12,
              marginBottom: 10,
            }}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ fontWeight: "700", fontSize: 16 }}>{c.name}</Text>
              {c.waitingCount > 0 && (
                <View style={{ backgroundColor: "#FEF3C7", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                  <Text style={{ color: "#92400E", fontSize: 11, fontWeight: "600" }}>
                    {c.waitingCount} waiting
                  </Text>
                </View>
              )}
            </View>
            <Text style={{ color: "#6B7280", fontSize: 13, marginTop: 4 }}>
              {c.address}
            </Text>
            <Pressable
              onPress={() => onViewClinic(c.id)}
              style={{ marginTop: 8 }}
            >
              <Text style={{ color: "#2563EB", fontSize: 12, fontWeight: "600" }}>
                View details →
              </Text>
            </Pressable>
          </Pressable>
        ))}

        {!loading && tab === "doctor" && doctors.length === 0 && (
          <Text style={{ color: "#6B7280", textAlign: "center", marginTop: 20 }}>
            No doctors found.
          </Text>
        )}

        {!loading && tab === "doctor" && doctors.map((d) => (
          <Pressable
            key={d.id}
            onPress={() => onSelectDoctor(d.id)}
            style={{
              backgroundColor: "white",
              padding: 16,
              borderRadius: 12,
              marginBottom: 10,
            }}
          >
            <Text style={{ fontWeight: "700", fontSize: 16 }}>{d.name}</Text>
            <Text style={{ color: "#2563EB", fontSize: 12, fontWeight: "600", marginTop: 2 }}>
              {d.specialization || "General"}
            </Text>
            <Text style={{ color: "#6B7280", fontSize: 12, marginTop: 4 }}>
              {d.clinicName}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
