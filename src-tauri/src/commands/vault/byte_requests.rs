//! Decode small base64 UTF-8 headers separately from raw note and image bodies.

use std::path::PathBuf;

fn decode_base64_header(
    headers: &tauri::http::HeaderMap,
    name: &str,
    missing: &str,
) -> Result<String, String> {
    use base64::Engine;

    let encoded = headers
        .get(name)
        .ok_or(missing)?
        .to_str()
        .map_err(|error| error.to_string())?;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(encoded)
        .map_err(|error| error.to_string())?;
    String::from_utf8(bytes).map_err(|error| error.to_string())
}

pub(super) fn decode_note_bytes_request(
    body: &tauri::ipc::InvokeBody,
    headers: &tauri::http::HeaderMap,
) -> Result<(PathBuf, String), String> {
    let path = decode_base64_header(headers, "x-tolaria-note-path", "Missing note path")?;
    let tauri::ipc::InvokeBody::Raw(bytes) = body else {
        return Err("Note content must be UTF-8 bytes".to_string());
    };
    let content = String::from_utf8(bytes.clone()).map_err(|error| error.to_string())?;
    Ok((PathBuf::from(path), content))
}

pub(super) struct ImageBytesUpload<'a> {
    pub(super) vault_path: PathBuf,
    pub(super) filename: String,
    pub(super) bytes: &'a [u8],
}

pub(super) fn decode_image_bytes_request<'a>(
    body: &'a tauri::ipc::InvokeBody,
    headers: &tauri::http::HeaderMap,
) -> Result<ImageBytesUpload<'a>, String> {
    let vault_path = decode_base64_header(headers, "x-tolaria-vault-path", "Missing vault path")?;
    let filename = decode_base64_header(
        headers,
        "x-tolaria-image-filename",
        "Missing image filename",
    )?;
    let tauri::ipc::InvokeBody::Raw(bytes) = body else {
        return Err("Image content must be raw bytes".to_string());
    };
    Ok(ImageBytesUpload {
        vault_path: PathBuf::from(vault_path),
        filename,
        bytes,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use base64::Engine;
    use tauri::http::HeaderMap;
    use tauri::ipc::InvokeBody;

    fn encoded_headers(values: &[(&'static str, &str)]) -> HeaderMap {
        let mut headers = HeaderMap::new();
        for (name, value) in values {
            let encoded = base64::engine::general_purpose::STANDARD.encode(value);
            headers.insert(*name, encoded.parse().unwrap());
        }
        headers
    }

    #[test]
    fn large_note_and_unicode_path_roundtrip() {
        let path = "D:\\笔记\\日本語 🖼.md";
        let content = format!(
            "![photo](data:image/png;base64,{})\n中文 🖼",
            "A".repeat(8 * 1024 * 1024)
        );
        let body = InvokeBody::Raw(content.as_bytes().to_vec());
        let (decoded_path, decoded_content) =
            decode_note_bytes_request(&body, &encoded_headers(&[("x-tolaria-note-path", path)]))
                .unwrap();
        assert_eq!(decoded_path, PathBuf::from(path));
        assert_eq!(decoded_content, content);
    }

    #[test]
    fn malformed_note_bytes_fail() {
        let headers = encoded_headers(&[("x-tolaria-note-path", "/vault/note.md")]);
        assert!(decode_note_bytes_request(&InvokeBody::Raw(vec![255]), &headers).is_err());
        assert!(decode_note_bytes_request(&InvokeBody::Raw(vec![]), &HeaderMap::new()).is_err());
        assert!(
            decode_note_bytes_request(&InvokeBody::Json(serde_json::json!({})), &headers).is_err()
        );
        let mut invalid = HeaderMap::new();
        invalid.insert("x-tolaria-note-path", "%%%".parse().unwrap());
        assert!(decode_note_bytes_request(&InvokeBody::Raw(vec![]), &invalid).is_err());
        invalid.insert("x-tolaria-note-path", "/w==".parse().unwrap());
        assert!(decode_note_bytes_request(&InvokeBody::Raw(vec![]), &invalid).is_err());
    }

    #[test]
    fn large_image_and_unicode_headers_roundtrip_without_copying_body() {
        let image = vec![0xff; 8 * 1024 * 1024];
        let body = InvokeBody::Raw(image);
        let upload = decode_image_bytes_request(
            &body,
            &encoded_headers(&[
                ("x-tolaria-vault-path", "/vault/日本"),
                ("x-tolaria-image-filename", "写真 🖼.png"),
            ]),
        )
        .unwrap();
        assert_eq!(upload.vault_path, PathBuf::from("/vault/日本"));
        assert_eq!(upload.filename, "写真 🖼.png");
        let InvokeBody::Raw(bytes) = &body else {
            panic!("Expected raw image");
        };
        assert_eq!(upload.bytes.as_ptr(), bytes.as_ptr());
        assert_eq!(upload.bytes, bytes);
    }

    #[test]
    fn malformed_image_byte_requests_fail() {
        let body = InvokeBody::Raw(vec![0xff]);
        let headers = encoded_headers(&[
            ("x-tolaria-vault-path", "/vault"),
            ("x-tolaria-image-filename", "photo.png"),
        ]);
        for name in ["x-tolaria-vault-path", "x-tolaria-image-filename"] {
            let mut invalid = headers.clone();
            invalid.remove(name);
            assert!(decode_image_bytes_request(&body, &invalid).is_err());
            invalid.insert(name, "%%%".parse().unwrap());
            assert!(decode_image_bytes_request(&body, &invalid).is_err());
            invalid.insert(name, "/w==".parse().unwrap());
            assert!(decode_image_bytes_request(&body, &invalid).is_err());
        }
        assert!(
            decode_image_bytes_request(&InvokeBody::Json(serde_json::json!({})), &headers).is_err()
        );
    }
}
