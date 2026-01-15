import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

export default async function handler(req, res) {
  try {
    const { path } = req.query;

    if (!path) {
      return res.status(400).json({ error: "Missing file path" });
    }

    // Generate signed URL (valid for 10 mins = 600 sec)
    const { data, error } = await supabase.storage
      .from("Fileshare")
      .createSignedUrl(path, 600);

    if (error || !data?.signedUrl) {
      console.error("Signed URL error:", error);
      return res.status(404).json({ error: "File not found" });
    }

    const fileName = path.split("/").pop();

    // Guess file type from extension (simple)
    const ext = fileName.split(".").pop().toLowerCase();
    let type = "application/octet-stream";

    if (["png", "jpg", "jpeg", "webp"].includes(ext)) type = "image/" + ext;
    if (ext === "pdf") type = "application/pdf";

    return res.status(200).json({
      signedUrl: data.signedUrl,
      name: fileName,
      type
    });

  } catch (err) {
    console.error("File info error:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
