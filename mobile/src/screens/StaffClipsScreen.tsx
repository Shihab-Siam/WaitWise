import { useState, useEffect, useCallback } from "react";
import { View, Text, ScrollView, Alert, ActivityIndicator, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Card, Button, Input, EmptyState } from "../components/ui";
import { useTheme } from "../ThemeProvider";
import { api } from "../api/client";
import { S, R } from "../theme";

export default function StaffClipsScreen({ onBack }: { onBack: () => void }) {
  const { C, T } = useTheme();
  const [clips, setClips] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  // Form State
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");

  const loadClips = useCallback(async () => {
    try {
      const { data } = await api.get("/api/clips");
      setClips(data.data || []);
    } catch (e) {
      console.log("Failed to load clips", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadClips(); }, [loadClips]);

  async function uploadClip() {
    if (!title.trim() || !url.trim()) {
      return Alert.alert("Missing Info", "Please provide a title and a YouTube URL.");
    }
    setUploading(true);
    try {
      await api.post("/api/clips", { title, videoUrl: url, description });
      Alert.alert("Success", "Clip added successfully!");
      setTitle("");
      setUrl("");
      setDescription("");
      await loadClips(); // Refresh the list
    } catch (e: any) {
      Alert.alert("Upload Failed", e?.response?.data?.error || e.message);
    } finally {
      setUploading(false);
    }
  }

  async function deleteClip(id: number) {
    Alert.alert("Delete Clip", "Are you sure you want to remove this clip?", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        try {
          await api.delete(`/api/clips/${id}`);
          await loadClips();
        } catch (e: any) {
          Alert.alert("Error", "Could not delete clip.");
        }
      }}
    ]);
  }

  return (
    <Screen>
      <Header title="Manage Health Clips" subtitle="Upload educational videos for patients" onBack={onBack} />
      
      <ScrollView contentContainerStyle={{ padding: S.lg }} keyboardShouldPersistTaps="handled">
        
        {/* UPLOAD FORM */}
        <Card style={{ marginBottom: S.xl }}>
          <Text style={[T.h3, { marginBottom: S.md }]}>Add New Video</Text>
          <Input label="Video Title" value={title} onChangeText={setTitle} placeholder="e.g., Managing Diabetes" />
          <Input label="YouTube URL" value={url} onChangeText={setUrl} placeholder="https://youtube.com/watch?v=..." autoCapitalize="none" />
          <Input label="Short Description (Optional)" value={description} onChangeText={setDescription} placeholder="What is this video about?" multiline />
          
          <Button title="Upload Clip" icon="cloud-upload-outline" onPress={uploadClip} loading={uploading} style={{ marginTop: S.sm }} />
        </Card>

        {/* EXISTING CLIPS LIST */}
        <Text style={[T.micro, { marginBottom: S.md }]}>Uploaded Clips ({clips.length})</Text>

        {loading ? (
          <ActivityIndicator color={C.primary} />
        ) : clips.length === 0 ? (
          <EmptyState icon="videocam-outline" title="No clips yet" description="Upload your first educational video above." />
        ) : (
          clips.map((clip) => (
            <Card key={clip.id} style={{ marginBottom: S.sm, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <View style={{ flex: 1, paddingRight: S.md }}>
                <Text style={T.bodyStrong} numberOfLines={1}>{clip.title}</Text>
                <Text style={[T.caption, { color: C.ink3, marginTop: 2 }]} numberOfLines={1}>{clip.videoUrl}</Text>
              </View>
              <Pressable onPress={() => deleteClip(clip.id)} hitSlop={8} style={{ padding: S.sm }}>
                <Ionicons name="trash-outline" size={20} color={C.danger} />
              </Pressable>
            </Card>
          ))
        )}

      </ScrollView>
    </Screen>
  );
}
