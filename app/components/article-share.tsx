"use client";

import { useEffect, useRef, useState } from "react";

interface ArticleShareProps {
  title: string;
  url?: string;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to execCommand below when Clipboard API is blocked or unavailable.
    }
  }

  if (typeof document === "undefined") {
    return false;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  textarea.focus({ preventScroll: true });
  textarea.select();
  textarea.setSelectionRange(0, text.length);

  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  } finally {
    document.body.removeChild(textarea);
  }
  return copied;
}

export function ArticleShare({ title, url }: ArticleShareProps) {
  const [shareUrl, setShareUrl] = useState(url || "");
  const [message, setMessage] = useState("");
  const [showInstagramLink, setShowInstagramLink] = useState(false);
  const [showManualUrl, setShowManualUrl] = useState(false);
  const [copied, setCopied] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const { origin, pathname, hostname } = window.location;
    if (!url || (hostname !== "localhost" && hostname !== "127.0.0.1")) {
      setShareUrl(`${origin}${pathname}`);
    } else {
      setShareUrl(url);
    }

    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, [url]);

  function scheduleMessageReset(clearExtras = true) {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      setMessage("");
      if (clearExtras) {
        setShowInstagramLink(false);
        setShowManualUrl(false);
      }
    }, 6000);
  }

  function getLiveShareUrl() {
    if (shareUrl) {
      return shareUrl;
    }
    if (typeof window !== "undefined") {
      return `${window.location.origin}${window.location.pathname}`;
    }
    return "";
  }

  const resolvedUrl = getLiveShareUrl();
  const encodedUrl = encodeURIComponent(resolvedUrl);
  const encodedTitle = encodeURIComponent(title);
  const encodedWhatsAppText = encodeURIComponent(`${title} — ${resolvedUrl}`);

  const shareTargets = [
    {
      label: "LinkedIn",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      ariaLabel: "Share this article on LinkedIn",
    },
    {
      label: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedTitle}`,
      ariaLabel: "Share this article on Facebook",
    },
    {
      label: "X",
      href: `https://x.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`,
      ariaLabel: "Share this article on X",
    },
    {
      label: "Threads",
      href: `https://www.threads.com/intent/post?text=${encodedTitle}&url=${encodedUrl}`,
      ariaLabel: "Share this article on Threads",
    },
    {
      label: "WhatsApp",
      href: `https://api.whatsapp.com/send?text=${encodedWhatsAppText}`,
      ariaLabel: "Share this article on WhatsApp",
    },
  ];

  async function shareToInstagram() {
    const targetUrl = getLiveShareUrl();
    setShowInstagramLink(false);
    setShowManualUrl(false);

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text: title, url: targetUrl });
        setMessage("Share sheet opened.");
        scheduleMessageReset();
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
      }
    }

    const didCopy = await copyTextToClipboard(targetUrl);
    setShowInstagramLink(true);
    if (didCopy) {
      setMessage("Link copied! Paste it into your Instagram bio, Story link, or DM.");
      scheduleMessageReset(false);
    } else {
      setShowManualUrl(true);
      setMessage("Copy this link and paste it into Instagram:");
      scheduleMessageReset(false);
    }
  }

  async function copyLink() {
    const targetUrl = getLiveShareUrl();
    setShowInstagramLink(false);
    setShowManualUrl(false);
    const didCopy = await copyTextToClipboard(targetUrl);
    if (didCopy) {
      setCopied(true);
      setMessage("Article link copied to clipboard.");
      scheduleMessageReset();
    } else {
      setShowManualUrl(true);
      setMessage("Copy this article link:");
      scheduleMessageReset(false);
    }
  }

  return (
    <section className="article-share" aria-label="Share this article">
      <span className="article-share-title">Enjoyed this article? Share it:</span>
      <div className="share-buttons">
        {shareTargets.map((target) => (
          <a
            key={target.label}
            href={target.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={target.ariaLabel}
          >
            {target.label}
          </a>
        ))}
        <button type="button" onClick={() => void shareToInstagram()}>
          Instagram
        </button>
        <button type="button" onClick={() => void copyLink()}>
          {copied ? "Copied!" : "Copy link"}
        </button>
      </div>
      <div className="share-feedback" role="status" aria-live="polite">
        {message && (
          <div className="share-feedback-row">
            <span>{message}</span>
            {showManualUrl && (
              <input
                type="text"
                readOnly
                value={resolvedUrl}
                aria-label="Article URL"
                className="share-url-input"
                onClick={(event) => event.currentTarget.select()}
              />
            )}
            {showInstagramLink && (
              <a
                href="https://www.instagram.com/"
                target="_blank"
                rel="noopener noreferrer"
              >
                Open Instagram ↗
              </a>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
