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
  FaExternalLinkAlt,
  FaPlus,
  FaChalkboard,
  FaTrash,
} from "react-icons/fa";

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
  if (domain.includes("miro.com")) return { icon: <FaChalkboard className="text-amber-500" />, label: "Miro", bg: "bg-amber-500/10" };
  if (domain.includes("figma.com")) return { icon: <FaFigma className="text-pink-500" />, label: "Figma", bg: "bg-pink-500/10" };
  if (domain.includes("github.com")) return { icon: <FaGithub className="text-gray-800 dark:text-gray-200" />, label: "GitHub", bg: "bg-gray-500/10" };
  if (domain.includes("gitlab.com")) return { icon: <FaGitlab className="text-orange-500" />, label: "GitLab", bg: "bg-orange-500/10" };
  if (domain.includes("t.me") || domain.includes("telegram")) return { icon: <FaTelegram className="text-sky-500" />, label: "Telegram", bg: "bg-sky-500/10" };
  if (domain.includes("discord")) return { icon: <FaDiscord className="text-indigo-500" />, label: "Discord", bg: "bg-indigo-500/10" };
  if (domain.includes("drive.google") || domain.includes("docs.google")) return { icon: <FaGoogleDrive className="text-emerald-500" />, label: "Google Docs", bg: "bg-emerald-500/10" };
  if (domain.includes("youtube.com") || domain.includes("youtu.be")) return { icon: <FaYoutube className="text-red-500" />, label: "YouTube", bg: "bg-red-500/10" };
  if (domain.includes("trello.com")) return { icon: <FaTrello className="text-blue-500" />, label: "Trello", bg: "bg-blue-500/10" };
  return { icon: <FaGlobe className="text-purple-500" />, label: domain || "Ссылка", bg: "bg-purple-500/10" };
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
      className="flex items-center gap-3 p-3.5 rounded-xl bg-white dark:bg-gray-900/70 border border-gray-200 dark:border-gray-800 hover:border-purple-500/60 hover:shadow-md transition-all group"
    >
      <div className={`w-10 h-10 rounded-xl ${badge.bg} flex items-center justify-center text-lg shrink-0`}>
        {badge.icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-sm text-gray-900 dark:text-white truncate">{name || badge.label}</span>
          <span className="text-[11px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 shrink-0">
            {badge.label}
          </span>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">{href}</p>
      </div>
      <FaExternalLinkAlt className="text-gray-400 group-hover:text-purple-500 transition-colors shrink-0 text-xs" />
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
        <h3 className="text-base font-bold text-gray-900 dark:text-white">Внешние ссылки и ресурсы</h3>
        {onAddLink && (
          <button
            onClick={onAddLink}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-medium transition-colors"
          >
            <FaPlus size={11} />
            Добавить
          </button>
        )}
      </div>
      {items.length > 0 ? (
        <div className="grid grid-cols-1 gap-2.5">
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
                  className="absolute top-2.5 right-8 p-1.5 rounded-lg bg-white/90 dark:bg-gray-800/90 text-gray-400 hover:text-red-500 opacity-0 group-hover/card:opacity-100 transition-opacity shadow-sm"
                  title="Удалить ссылку"
                >
                  <FaTrash size={11} />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-gray-500 dark:text-gray-400 text-sm py-3">
          Внешних ссылок пока нет — добавьте Figma, Google Docs, презентацию или стенд деплоя.
        </p>
      )}
    </div>
  );
};
