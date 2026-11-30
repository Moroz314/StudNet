import React, { useState, useRef, useEffect } from "react";
import {
  FaFilePdf,
  FaFileImage,
  FaFileCode,
  FaFileArchive,
  FaFileWord,
  FaFileExcel,
  FaFileVideo,
  FaFileAudio,
  FaFile,
  FaDownload,
  FaEllipsisV,
  FaTrash,
  FaEye,
} from "react-icons/fa";
import { normalizeAssetUrl } from "../../../services/api";

const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp"]);
const CODE_EXTS = new Set(["js", "jsx", "ts", "tsx", "html", "css", "py", "java", "go", "rs", "cpp", "c", "json", "sql", "md", "yml", "yaml", "sh"]);
const ARCHIVE_EXTS = new Set(["zip", "rar", "7z", "tar", "gz"]);

export const FileCard = ({
  file,
  name,
  size,
  uploadDate,
  uploadedBy,
  participantsMap = {},
  onDownload,
  onDelete,
  onPreview,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [imgErr, setImgErr] = useState(false);
  const menuRef = useRef(null);

  const displayName = file?.original_filename ?? name ?? "Файл";
  const ext = displayName.split(".").pop()?.toLowerCase() || "";
  const mime = (file?.mime_type || "").toLowerCase();
  const isImage = mime.startsWith("image/") || IMAGE_EXTS.has(ext);
  const previewUrl = isImage && !imgErr ? normalizeAssetUrl(file?.download_url) : null;

  const displaySize = file?.size_bytes ?? (typeof size === "number" ? size : 0);
  const displayDate = file?.uploaded_at ? formatDate(file.uploaded_at) : uploadDate ?? "Сегодня";

  const uploaderObj = file?.uploaded_by != null ? participantsMap[file.uploaded_by] : null;
  const displayUploadedBy = uploaderObj
    ? [uploaderObj.name, uploaderObj.lastname].filter(Boolean).join(" ") || uploaderObj.username
    : uploadedBy || (file?.uploaded_by ? `ID ${file.uploaded_by}` : "");

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const getFileIcon = () => {
    if (ext === "pdf" || mime === "application/pdf") return <FaFilePdf className="text-red-500" />;
    if (isImage) return <FaFileImage className="text-emerald-500" />;
    if (mime.startsWith("video/") || ["mp4", "webm", "mov"].includes(ext)) return <FaFileVideo className="text-pink-500" />;
    if (mime.startsWith("audio/") || ["mp3", "wav", "ogg"].includes(ext)) return <FaFileAudio className="text-indigo-500" />;
    if (CODE_EXTS.has(ext)) return <FaFileCode className="text-blue-500" />;
    if (ARCHIVE_EXTS.has(ext)) return <FaFileArchive className="text-amber-500" />;
    if (["doc", "docx"].includes(ext)) return <FaFileWord className="text-blue-600" />;
    if (["xls", "xlsx", "csv"].includes(ext)) return <FaFileExcel className="text-green-600" />;
    return <FaFile className="text-gray-400" />;
  };

  return (
    <div className="bg-white dark:bg-[#141828] border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden hover:border-purple-500/60 hover:shadow-md transition-all group flex flex-col">
      {/* Image preview banner if image */}
      {previewUrl ? (
        <div
          onClick={() => onPreview?.(file, previewUrl)}
          className="h-32 w-full bg-gray-100 dark:bg-gray-900 overflow-hidden cursor-pointer relative"
        >
          <img
            src={previewUrl}
            alt={displayName}
            onError={() => setImgErr(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
            <FaEye className="text-white opacity-0 group-hover:opacity-100 transition-opacity text-lg" />
          </div>
        </div>
      ) : null}

      <div className="p-3.5 flex-1 flex flex-col justify-between">
        <div className="flex items-start justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-gray-800/90 flex items-center justify-center text-lg shrink-0">
              {getFileIcon()}
            </div>
            <div className="min-w-0">
              <h4 className="text-gray-900 dark:text-white font-semibold truncate text-xs" title={displayName}>
                {displayName}
              </h4>
              <p className="text-gray-500 dark:text-gray-400 text-[11px]">
                {formatSize(displaySize)} {ext ? `• ${ext.toUpperCase()}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onDownload && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDownload(file);
                }}
                className="p-1.5 rounded-lg text-gray-400 hover:text-purple-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                title="Скачать"
              >
                <FaDownload size={12} />
              </button>
            )}
            <div className="relative" ref={menuRef}>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen((v) => !v);
                }}
                className="p-1.5 rounded-lg text-gray-400 hover:text-purple-500 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <FaEllipsisV size={12} />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-full mt-1 py-1 w-36 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl z-20">
                  {previewUrl && onPreview && (
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        onPreview(file, previewUrl);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center gap-2"
                    >
                      <FaEye size={11} /> Просмотр
                    </button>
                  )}
                  {onDownload && (
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        onDownload(file);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center gap-2"
                    >
                      <FaDownload size={11} /> Скачать
                    </button>
                  )}
                  {onDelete && file && (
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        onDelete(file);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-2"
                    >
                      <FaTrash size={11} /> Удалить
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400 pt-2 border-t border-gray-100 dark:border-gray-800">
          <span>{displayDate}</span>
          {displayUploadedBy && <span className="truncate max-w-[120px]">{displayUploadedBy}</span>}
        </div>
      </div>
    </div>
  );
};

function formatSize(bytes) {
  if (bytes == null || isNaN(bytes)) return "—";
  const n = Number(bytes);
  if (n === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(n) / Math.log(k));
  return `${parseFloat((n / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function formatDate(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return "Сегодня";
  return d.toLocaleDateString("ru-RU");
}
