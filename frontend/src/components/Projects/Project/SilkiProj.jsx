import React from "react";
import {
  FaGithub,
  FaGitlab,
  FaTelegram,
  FaFigma,
  FaDiscord,
  FaGoogleDrive,
  FaYoutube,
  FaTrello,
  FaGlobe,
  FaChalkboard,
} from "react-icons/fa";
import { FiExternalLink, FiPlus, FiTrash2 } from "react-icons/fi";

function normalizeHref(url = "") {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `https://${url}`;
}

function extractDomain(url) {
  try {
    const u = new URL(normalizeHref(url));
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function getServiceBadge(domain) {
  if (domain.includes("miro.com")) return { icon: <FaChalkboard className="text-amber-500" />, label: "Miro" };
  if (domain.includes("figma.com")) return { icon: <FaFigma className="text-pink-500" />, label: "Figma" };
  if (domain.includes("github.com")) return { icon: <FaGithub className="text-zinc-800 dark:text-zinc-200" />, label: "GitHub" };
  if (domain.includes("gitlab.com")) return { icon: <FaGitlab className="text-orange-500" />, label: "GitLab" };
  if (domain.includes("t.me") || domain.includes("telegram")) return { icon: <FaTelegram className="text-sky-500" />, label: "Telegram" };
  if (domain.includes("discord")) return { icon: <FaDiscord className="text-indigo-500" />, label: "Discord" };
  if (domain.includes("drive.google") || domain.includes("docs.google")) return { icon: <FaGoogleDrive className="text-emerald-500" />, label: "Google Docs" };
  if (domain.includes("youtube.com") || domain.includes("youtu.be")) return { icon: <FaYoutube className="text-red-500" />, label: "YouTube" };
  if (domain.includes("trello.com")) return { icon: <FaTrello className="text-blue-500" />, label: "Trello" };
  return { icon: <FaGlobe className="text-violet-600 dark:text-violet-400" />, label: domain || "Ссылка" };
}

export const SilkiProj = ({ name, link }) => {
  const href = normalizeHref(link);
  const domain = extractDomain(href);
  const badge = getServiceBadge(domain);

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-3 p-3 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 hover:border-violet-500/60 transition-colors group"
    >
      <div className="w-9 h-9 rounded-lg bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-base shrink-0">
        {badge.icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm text-zinc-900 dark:text-zinc-100 truncate">{name || badge.label}</span>
          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 shrink-0">
            {badge.label}
          </span>
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5 font-mono">{href}</p>
      </div>
      <FiExternalLink className="text-zinc-400 group-hover:text-violet-500 transition-colors shrink-0" size={14} />
    </a>
  );
};

export const LinksSection = ({ links = [], onAddLink, onRemoveLink }) => {
  const items = (links || [])
    .map((item) => {
      if (typeof item === "string") {
        return { name: extractDomain(item) || item, link: item };
      }
      return {
        name: item?.name ?? item?.title ?? extractDomain(item?.link || item?.url || ""),
        link: item?.link ?? item?.url ?? "",
      };
    })
    .filter((l) => l.link);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Внешние ссылки и ресурсы</h3>
        {onAddLink && (
          <button
            onClick={onAddLink}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-medium transition-colors"
          >
            <FiPlus size={12} />
            Добавить
          </button>
        )}
      </div>
      {items.length > 0 ? (
        <div className="grid grid-cols-1 gap-2">
          {items.map((silk, index) => (
            <div key={index} className="relative group/card">
              <SilkiProj name={silk.name} link={silk.link} />
              {onRemoveLink && (
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onRemoveLink(index);
                  }}
                  className="absolute top-2.5 right-9 p-1.5 rounded-md bg-white/95 dark:bg-[#111114]/95 border border-zinc-200 dark:border-zinc-700 text-zinc-400 hover:text-red-500 opacity-100 sm:opacity-0 sm:group-hover/card:opacity-100 transition-opacity"
                  title="Удалить ссылку"
                >
                  <FiTrash2 size={12} />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-zinc-500 dark:text-zinc-400 text-xs py-2">
          Внешних ссылок пока нет — добавьте Figma, Google Docs, репозиторий или стенд деплоя.
        </p>
      )}
    </div>
  );
};
