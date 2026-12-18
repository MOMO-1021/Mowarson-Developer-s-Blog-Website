"use client";

import { useEffect, useRef, useState } from "react";

interface ArticleShareProps {
  slug?: string;
  title: string;
  url?: string;
  socialImageUrl?: string;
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

function isMobileShareDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function ArticleShare({
  slug,
  title,
  url,
  socialImageUrl,
}: ArticleShareProps) {
  const [shareUrl, setShareUrl] = useState(url || "");
  const [message, setMessage] = useState("");
  const [showInstagramPanel, setShowInstagramPanel] = useState(false);
  const [showManualUrl, setShowManualUrl] = useState(false);
  const [copied, setCopied] = useState(false);
  const [captionCopied, setCaptionCopied] = useState(false);
  const [canMobileNativeShare, setCanMobileNativeShare] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const { origin, pathname, hostname } = window.location;
    if (!url || (hostname !== "localhost" && hostname !== "127.0.0.1")) {
      setShareUrl(`${origin}${pathname}`);
    } else {
      setShareUrl(url);
    }

    setCanMobileNativeShare(
      isMobileShareDevice() && typeof navigator.share === "function",
    );

    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, [url]);

  function clearResetTimer() {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }

  function scheduleMessageReset() {
    clearResetTimer();
    resetTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      setCaptionCopied(false);
      setMessage("");
      setShowManualUrl(false);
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
  const instagramDownloadName = slug ? `${slug}-instagram-card.jpg` : "article-instagram-card.jpg";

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

  async function triggerMobileNativeShare() {
    const targetUrl = getLiveShareUrl();
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
      return false;
    }
    try {
      await navigator.share({ title, text: title, url: targetUrl });
      setMessage("Share sheet opened — choose Instagram to share.");
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return false;
      }
      return false;
    }
  }

  async function shareToInstagram() {
    clearResetTimer();
    const targetUrl = getLiveShareUrl();
    setCopied(false);
    setCaptionCopied(false);
    setShowManualUrl(false);

    const didCopy = await copyTextToClipboard(targetUrl);
    setShowInstagramPanel(true);

    if (didCopy) {
      setMessage(
        "Link copied! Paste it into an Instagram DM, Story Link sticker, or bio.",
      );
    } else {
      setShowManualUrl(true);
      setMessage("Copy this link and paste it into Instagram:");
    }

    if (canMobileNativeShare) {
      await triggerMobileNativeShare();
    }
  }

  async function copyInstagramCaption() {
    clearResetTimer();
    const targetUrl = getLiveShareUrl();
    const didCopy = await copyTextToClipboard(`${title}\n\nRead here: ${targetUrl}`);
    if (didCopy) {
      setCaptionCopied(true);
      setMessage("Caption and link copied! Paste them into your Instagram post or DM.");
    } else {
      setShowManualUrl(true);
      setMessage("Copy this article link for Instagram:");
    }
  }

  async function copyLink() {
    const targetUrl = getLiveShareUrl();
    setShowInstagramPanel(false);
    setShowManualUrl(false);
    setCaptionCopied(false);
    const didCopy = await copyTextToClipboard(targetUrl);
    if (didCopy) {
      setCopied(true);
      setMessage("Article link copied to clipboard.");
      scheduleMessageReset();
    } else {
      setShowManualUrl(true);
      setMessage("Copy this article link:");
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
        <button
          type="button"
          aria-expanded={showInstagramPanel}
          aria-label="Share this article on Instagram"
          className={showInstagramPanel ? "is-active" : undefined}
          onClick={() => void shareToInstagram()}
        >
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
          </div>
        )}
      </div>
      {showInstagramPanel && (
        <div className="share-instagram-panel" role="region" aria-label="Share on Instagram">
          <div className="share-instagram-head">
            <strong>Share on Instagram</strong>
            <button
              type="button"
              className="share-instagram-close"
              aria-label="Close Instagram share options"
              onClick={() => {
                setShowInstagramPanel(false);
                setShowManualUrl(false);
                setMessage("");
                setCaptionCopied(false);
              }}
            >
              Close
            </button>
          </div>
          <p>
            Instagram doesn&apos;t support direct web URL share links, so we copied the
            article link for you. Send it in a DM, add it as a Story Link sticker, or
            paste it in your bio.
          </p>
          <div className="share-instagram-actions">
            <a
              href="https://www.instagram.com/direct/inbox/"
              target="_blank"
              rel="noopener noreferrer"
              className="share-instagram-btn is-primary"
            >
              Open Instagram DMs ↗
            </a>
            <a
              href="https://www.instagram.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="share-instagram-btn"
            >
              Open Instagram ↗
            </a>
            <button
              type="button"
              className="share-instagram-btn"
              onClick={() => void copyInstagramCaption()}
            >
              {captionCopied ? "Caption copied!" : "Copy caption & link"}
            </button>
            {socialImageUrl && (
              <a
                href={socialImageUrl}
                download={instagramDownloadName}
                className="share-instagram-btn"
              >
                Download Story / Post image
              </a>
            )}
            {canMobileNativeShare && (
              <button
                type="button"
                className="share-instagram-btn"
                onClick={() => void triggerMobileNativeShare()}
              >
                Share via Instagram app
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
