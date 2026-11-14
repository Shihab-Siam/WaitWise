import { useEffect, useState, useRef } from "react"; // Added useRef
import { View, Text, Pressable, ScrollView, ActivityIndicator, Modal, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Card, Input, EmptyState, Badge, Pagination } from "../components/ui"; // Added Pagination
import { useTheme } from "../ThemeProvider";
import { api } from "../api/client";
import { S, R } from "../theme";
import { useLanguage } from "../LanguageProvider";

type Tab = "clinic" | "doctor";

export default function ClinicSearchScreen({
  onBack, onSelectClinic, onSelectDoctor, onViewClinic, onOpenMap,
}: {
  onBack: () => void; onSelectClinic: (id: number) => void; onSelectDoctor: (id: number) => void;
  onViewClinic: (id: number) => void; onOpenMap: () => void;
}) {
  const { C, T } = useTheme();
  const { t } = useLanguage();
  const [tab, setTab] = useState<Tab>("clinic");
  const [q, setQ] = useState("");
  const [clinics, setClinics] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [specializations, setSpecializations] = useState<string[]>([]);
  const [selectedSpec, setSelectedSpec] = useState<string>("");
  const [loading, setLoading] = useState(false);
  
  // Pagination State
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  
  // State for our custom dropdown
  const [showSpecPicker, setShowSpecPicker] = useState(false);
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    (async () => {
      try { const { data } = await api.get("/api/search/specializations"); setSpecializations(data.data ?? []); } catch {}
    })();
  }, []);

  // Reset page to 1 whenever the search query or tab changes
  useEffect(() => {
    setPage(1);
  }, [q, tab, selectedSpec]);

  // Scroll to top when page changes
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [page]);

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        if (tab === "clinic") {
          // Added page & limit
          const { data } = await api.get(`/api/search/clinics?q=${encodeURIComponent(q)}&page=${page}&limit=2`);
          setClinics(data.data || []);
          setTotalPages(data.totalPages || 1); // Ensure your backend returns this!
        } else {
          const spec = selectedSpec ? `&specialization=${encodeURIComponent(selectedSpec)}` : "";
          // Added page & limit
          const { data } = await api.get(`/api/search/doctors?q=${encodeURIComponent(q)}${spec}&page=${page}&limit=5`);
          setDoctors(data.data || []);
          setTotalPages(data.totalPages || 1); // Ensure your backend returns this!
        }
      } catch (err) {
        console.log("Search failed", err);
      } finally { 
        setLoading(false); 
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q, tab, selectedSpec, page]); // Added page to dependencies

  return (
    <Screen>
      <Header title={t("findClinicOrDoctor")} onBack={onBack} />
      <View style={{ backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.border }}>
        <View style={{ flexDirection: "row", paddingHorizontal: S.lg }}>
          {(["clinic", "doctor"] as Tab[]).map((tabItem) => (
            <Pressable key={tabItem} onPress={() => setTab(tabItem)} style={{
              flex: 1, paddingVertical: S.md, alignItems: "center",
              borderBottomWidth: 2, borderBottomColor: tab === tabItem ? C.primary : "transparent",
            }}>
              <Text style={{ fontWeight: "600", color: tab === tabItem ? C.primaryText : C.ink2, fontSize: 14 }}>
                {tabItem === "clinic" ? t("byClinic") : t("byDoctor")}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <ScrollView 
        ref={scrollRef} 
        contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + S.xxl }} 
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ marginBottom: S.md }}>
          <Pressable onPress={onOpenMap} style={{
            flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8,
            backgroundColor: C.primaryTint, padding: 12, borderRadius: R.md,
          }}>
            <Ionicons name="map-outline" size={18} color={C.primaryText} />
            <Text style={{ color: C.primaryText, fontWeight: "600" }}>{t("showOnMap")}</Text>
          </Pressable>
        </View>

        <Input
          value={q}
          onChangeText={setQ}
          placeholder={tab === "clinic" ? t("searchClinicPlace") : t("searchDoctorPlace")}
        />

        {/* CUSTOM DROP-DOWN TRIGGER */}
        {tab === "doctor" && specializations.length > 0 && (
          <Pressable 
            onPress={() => setShowSpecPicker(true)}
            style={{
              flexDirection: "row", justifyContent: "space-between", alignItems: "center",
              backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
              borderRadius: R.md, paddingHorizontal: S.lg, paddingVertical: 14,
              marginBottom: S.lg,
            }}
          >
            <Text style={{ color: selectedSpec ? C.ink : C.ink3, fontSize: 15 }}>
              {selectedSpec || t("allSpecialties")}
            </Text>
            <Ionicons name="chevron-down" size={20} color={C.ink2} />
          </Pressable>
        )}

        {loading && <ActivityIndicator color={C.primary} style={{ marginTop: S.lg }} />}

        {!loading && tab === "clinic" && clinics.length === 0 && (
          <EmptyState icon="business-outline" title={t("noClinicsFound")} description="Try a different name or area." />
        )}
        {!loading && tab === "clinic" && clinics.map((c) => (
          <Pressable key={c.id} onPress={() => onSelectClinic(c.id)} style={{ marginBottom: S.sm }}>
            <Card>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: S.sm }}>
                <Text style={[T.bodyStrong, { flex: 1 }]}>{c.name}</Text>
                {c.waitingCount > 0 && <Badge label={`${c.waitingCount} waiting`} variant="warning" dot />}
              </View>
              <Text style={[T.caption, { marginTop: 4 }]}>{c.address}</Text>
              <Pressable onPress={() => onViewClinic(c.id)} style={{ marginTop: S.sm }}>
                <Text style={[T.captionStrong, { color: C.primaryText }]}>{t("viewDetails")}</Text>
              </Pressable>
            </Card>
          </Pressable>
        ))}

        {!loading && tab === "doctor" && doctors.length === 0 && (
          <EmptyState icon="medkit-outline" title={t("noDoctorsFound")} description="Try a different name or specialty." />
        )}
        {!loading && tab === "doctor" && doctors.map((d) => (
          <Pressable key={d.id} onPress={() => onSelectDoctor(d.id)} style={{ marginBottom: S.sm }}>
            <Card>
              <Text style={T.bodyStrong}>{d.name}</Text>
              <Text style={[T.captionStrong, { color: C.primaryText, marginTop: 2 }]}>{d.specialization || "General"}</Text>
              <Text style={[T.caption, { marginTop: 4 }]}>{d.clinicName}</Text>
            </Card>
          </Pressable>
        ))}

        {/* THE PAGINATION COMPONENT */}
        {!loading && (
          <Pagination 
            currentPage={page} 
            totalPages={totalPages} 
            onPageChange={setPage} 
          />
        )}

      </ScrollView>

      {/* CUSTOM DROP-DOWN MODAL */}
      <Modal visible={showSpecPicker} transparent animationType="slide">
        <Pressable style={{ flex: 1, backgroundColor: C.overlay }} onPress={() => setShowSpecPicker(false)}>
          <View style={{ flex: 1, justifyContent: "flex-end" }}>
            <Pressable 
              style={{ 
                backgroundColor: C.surface, 
                borderTopLeftRadius: R.xl, 
                borderTopRightRadius: R.xl,
                maxHeight: "70%",
                paddingBottom: insets.bottom + S.lg,
              }} 
              onPress={(e) => e.stopPropagation()}
            >
              <View style={{ padding: S.lg, borderBottomWidth: 1, borderBottomColor: C.border }}>
                <Text style={[T.h3, { textAlign: "center" }]}>Select Specialty</Text>
              </View>
              <ScrollView>
                <Pressable
                  onPress={() => { setSelectedSpec(""); setShowSpecPicker(false); }}
                  style={{ padding: S.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border, backgroundColor: selectedSpec === "" ? C.primaryTint : "transparent" }}
                >
                  <Text style={{ color: selectedSpec === "" ? C.primaryText : C.ink, fontSize: 16, fontWeight: selectedSpec === "" ? "600" : "400" }}>
                    All specialties
                  </Text>
                </Pressable>
                {specializations.map((s) => (
                  <Pressable
                    key={s}
                    onPress={() => { setSelectedSpec(s); setShowSpecPicker(false); }}
                    style={{ padding: S.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border, backgroundColor: selectedSpec === s ? C.primaryTint : "transparent" }}
                  >
                    <Text style={{ color: selectedSpec === s ? C.primaryText : C.ink, fontSize: 16, fontWeight: selectedSpec === s ? "600" : "400" }}>
                      {s}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </Screen>
  );
}
