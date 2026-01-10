import { createClient } from "@supabase/supabase-js";
import formidable from "formidable";
import fs from "fs";

export const config = {
  api: {
    bodyParser: false, // required for file uploads
  },
};

// supabase client
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const form = formidable({ multiples: false });

  form.parse(req, async (err, fields, files) => {
    try {
      if (err) {
        console.error("Form parse error:", err);
        return res.status(400).json({ error: "File upload failed" });
      }

      const file = files.file;

      if (!file) {
        return res.status(400).json({ error: "No file received" });
      }

      const fileData = fs.readFileSync(file.filepath);
      const fileName = `${Date.now()}_${file.originalFilename}`;

      // upload to supabase
      const { error: uploadError } = await supabase.storage
        .from("Fileshare")
        .upload(fileName, fileData, {
          contentType: file.mimetype,
        });

      if (uploadError) {
        console.error("Supabase upload error:", uploadError);
        return res.status(500).json({ error: "Upload failed" });
      }

      // generate signed url (10 min)
      const { data, error: urlError } = await supabase.storage
        .from("Fileshare")
        .createSignedUrl(fileName, 600);

      if (urlError) {
        console.error("Signed URL error:", urlError);
        return res.status(500).json({ error: "Could not create download link" });
      }

      return res.status(200).json({
        message: "Upload successful",
        download_url: data.signedUrl,
      });

    } catch (e) {
      console.error("Server error:", e);
      return res.status(500).json({ error: "Server error" });
    }
  });
}
