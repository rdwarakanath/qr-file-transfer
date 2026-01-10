import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

export default async function handler(req, res) {
  try {
    const BUCKET = "Fileshare";

    // list files
    const { data: files, error } = await supabase.storage
      .from(BUCKET)
      .list("", { limit: 1000 });

    if (error) {
      console.error("List error:", error);
      return res.status(500).json({ error: "List failed" });
    }

    const now = Date.now();
    const MAX_AGE = 60 * 60 * 1000; // 1 hour

    const oldFiles = files.filter((file) => {
      const created = new Date(file.created_at).getTime();
      return now - created > MAX_AGE;
    });

    if (oldFiles.length === 0) {
      return res.json({ message: "No files to delete" });
    }

    const fileNames = oldFiles.map((f) => f.name);

    const { error: deleteError } = await supabase.storage
      .from(BUCKET)
      .remove(fileNames);

    if (deleteError) {
      console.error("Delete error:", deleteError);
      return res.status(500).json({ error: "Delete failed" });
    }

    return res.json({
      message: "Cleanup done",
      deleted: fileNames.length,
    });

  } catch (err) {
    console.error("Cleanup crash:", err);
    res.status(500).json({ error: "Server error" });
  }
}
