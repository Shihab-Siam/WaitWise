import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { Picker } from "@react-native-picker/picker";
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
  const [selectedSpec, setSelectedSpec] = useState<string>("");
  const [loading, setLoading] = useState(false);

  // Load specialties once — for the dropdown
  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/api/search/specializations");
        setSpecializations(data.data ?? []);
      } catch (err) {
        console.log("[search] specializations load failed", err);
      }
    })();
  }, []);

  // Search when tab / query / specialty changes
  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        if (tab === "clinic") {
          const { data } = await api.get(
            `/api/search/clinics?q=${encodeURIComponent(q)}`
          );
          setClinics(data.data || []);
        } else {
          const spec = selectedSpec
            ? `&specialization=${encodeURIComponent(selectedSpec)}`
            : "";
          const { data } = await api.get(
            `/api/search/doctors?q=${encodeURIComponent(q)}${spec}`
          );
          setDoctors(data.data || []);
        }
      } catch (err) {
        console.log("[search] failed", err);
      }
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

      {/* Tab switcher */}
      <View
        style={{
          flexDirection: "row",
          backgroundColor: "white",
          borderBottomWidth: 1,
          borderBottomColor: "#E5E7EB",
        }}
      >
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
          <Text
            style={{
              fontWeight: "700",
              color: tab === "clinic" ? "#2563EB" : "#6B7280",
            }}
          >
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
          <Text
            style={{
              fontWeight: "700",
              color: tab === "doctor" ? "#2563EB" : "#6B7280",
            }}
          >
            By Doctor
          </Text>
        </Pressable>
      </View>

      {/* Search + map + dropdown */}
      <View
        style={{
          padding: 16,
          backgroundColor: "white",
          borderBottomWidth: 1,
          borderBottomColor: "#E5E7EB",
        }}
      >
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
          <Text style={{ color: "#1E40AF", fontWeight: "700" }}>
            🗺️ Show on Map
          </Text>
        </Pressable>

        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={
            tab === "clinic"
              ? "Search place, clinic name..."
              : "Search doctor name..."
          }
          placeholderTextColor="#9CA3AF"
          style={{
            backgroundColor: "#F3F4F6",
            padding: 12,
            borderRadius: 10,
            fontSize: 15,
          }}
        />

        {/* Dropdown: only on doctor tab */}
        {tab === "doctor" && specializations.length > 0 && (
          <>
            <Text style={{ fontWeight: "700", marginTop: 12, marginBottom: 6 }}>
              Filter by specialty
            </Text>
            <View
              style={{
                backgroundColor: "#F9FAFB",
                borderWidth: 1,
                borderColor: "#E5E7EB",
                borderRadius: 10,
                overflow: "hidden",
              }}
            >
              <Picker
                selectedValue={selectedSpec}
                onValueChange={(v) => setSelectedSpec(String(v))}
              >
                <Picker.Item label="All specialties" value="" />
                {specializations.map((s) => (
                  <Picker.Item key={s} label={s} value={s} />
                ))}
              </Picker>
            </View>
          </>
        )}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
        {loading && <ActivityIndicator style={{ marginTop: 20 }} />}

        {!loading && tab === "clinic" && clinics.length === 0 && (
          <Text style={{ color: "#6B7280", textAlign: "center", marginTop: 20 }}>
            No clinics found.
          </Text>
        )}

        {!loading &&
          tab === "clinic" &&
          clinics.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => onSelectClinic(c.id)}
              style={{ backgroundColor: "white", padding: 16, borderRadius: 12, marginBottom: 10 }}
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
              <Text style={{ color: "#6B7280", fontSize: 13, marginTop: 4 }}>{c.address}</Text>
              <Pressable onPress={() => onViewClinic(c.id)} style={{ marginTop: 8 }}>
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

        {!loading &&
          tab === "doctor" &&
          doctors.map((d) => (
            <Pressable
              key={d.id}
              onPress={() => onSelectDoctor(d.id)}
              style={{ backgroundColor: "white", padding: 16, borderRadius: 12, marginBottom: 10 }}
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
