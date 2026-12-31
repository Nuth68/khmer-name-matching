import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  Camera,
  Check,
  Clock3,
  FileText,
  History,
  IdCard,
  ImagePlus,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  X,
} from "lucide-react";
import Button from "../../components/common/Button";
import Badge from "../../components/common/Badge";
import PageHeader from "../../components/common/PageHeader";

type ScanState = "idle" | "starting" | "live" | "captured" | "error";

export default function LiveScanPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [scanState, setScanState] = useState<ScanState>("idle");
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);

  const releaseCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  };

  const stopCamera = () => {
    releaseCamera();
    setError("");
    setScanState("idle");
  };

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => () => {
    if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
  }, [preview]);

  const startCamera = async () => {
    const video = videoRef.current;
    if (!video) return;

    if (!navigator.mediaDevices?.getUserMedia) {
      setError(window.isSecureContext
        ? "Camera access is unavailable in this browser."
        : "Camera access requires HTTPS or localhost. Open this page using a secure connection and try again.");
      setScanState("error");
      return;
    }
    setError("");
    setScanState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (videoRef.current !== video) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      video.srcObject = stream;
      await video.play();
      if (videoRef.current === video) setScanState("live");
    } catch (cause) {
      if (videoRef.current !== video) return;
      const playbackFailed = streamRef.current !== null;
      releaseCamera();
      const name = cause instanceof DOMException ? cause.name : "";
      let message = "Could not start the camera. Check that it is connected and available, then try again.";
      if (playbackFailed) {
        message = "Could not play the camera preview. Try starting the camera again.";
      } else if (name === "NotAllowedError") {
        message = "Camera access was blocked. Allow camera access in your browser settings and try again.";
      } else if (name === "NotFoundError") {
        message = "No camera was found. Connect a camera and try again.";
      } else if (name === "NotReadableError") {
        message = "Could not read from the camera. Close other apps that may be using it and try again.";
      }
      setError(message);
      setScanState("error");
    }
  };

  const captureDocument = () => {
    const video = videoRef.current;
    if (scanState !== "live" || !video) return;
    const frame = document.createElement("canvas");
    frame.width = video.videoWidth;
    frame.height = video.videoHeight;
    const context = frame.getContext("2d");
    if (!context || !frame.width || !frame.height) {
      setError("The camera frame isn’t ready. Try capturing again.");
      return;
    }
    context.drawImage(video, 0, 0);
    setPreview(frame.toDataURL("image/jpeg", 0.9));
    setError("");
    releaseCamera();
    setScanState("captured");
  };

  const uploadImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    releaseCamera();
    setError("");
    setPreview(URL.createObjectURL(file));
    setScanState("captured");
  };

  const handlePreviewError = () => {
    setPreview("");
    setError("Could not open this image. Try a JPG, PNG, or WebP file.");
    setScanState("error");
  };

  const resetScan = () => {
    setPreview("");
    setError("");
    setScanState("idle");
  };

  const isLive = scanState === "live";
  const isStarting = scanState === "starting";
  const isCaptured = scanState === "captured";
  const shutterLabel = isLive
    ? "Capture"
    : isCaptured ? "Scan again" : isStarting ? "Starting camera…" : "Start camera";

  return (
    <>
      <PageHeader title="Live Scan" description="Capture or upload a photo of an identity document.">
        <Button variant="secondary" onClick={() => setHistoryOpen(true)}><History size={16} /> Scan history</Button>
      </PageHeader>

      <div className="live-scan-layout">
        <section className="live-camera-card" aria-label="Document camera">
          <div className={`live-camera-view ${isLive ? "is-live" : ""}`}>
            <div className="live-camera-top">
              <span className="live-document-chip"><IdCard size={16} aria-hidden="true" /> Document</span>
              <span className="live-camera-status" role="status">
                {isLive && <span className="live-camera-dot" />}
                {isLive ? "Live" : isCaptured ? "Preview" : isStarting ? "Connecting" : "Camera off"}
              </span>
            </div>

            <div className="live-camera-stage">
              <video ref={videoRef} className="live-camera-video" playsInline muted aria-hidden="true" />
              {isCaptured ? (
                <img className="live-camera-image" src={preview} alt="Document preview" onError={handlePreviewError} />
              ) : (
                <div className="live-camera-target">
                  <div className="scan-frame" aria-hidden="true">
                    <i /><i /><i /><i />
                    {!isLive && <IdCard className="live-camera-placeholder" />}
                  </div>
                  <p>{isLive ? "Fit all four corners inside the frame" : "Place your ID inside the frame"}</p>
                </div>
              )}
            </div>

            <div className="live-camera-actions">
              <input ref={fileInputRef} type="file" accept="image/*" onChange={uploadImage} hidden />
              <button className="live-camera-control live-camera-upload" type="button" onClick={() => fileInputRef.current?.click()} disabled={isStarting}>
                <span><ImagePlus size={20} aria-hidden="true" /></span>
                Upload photo
              </button>
              <button className="live-camera-control live-shutter" type="button" onClick={isLive ? captureDocument : isCaptured ? resetScan : startCamera} disabled={isStarting}>
                <span>
                  {isLive ? <ScanLine size={27} aria-hidden="true" /> : isCaptured || isStarting ? (
                    <RefreshCw size={24} className={isStarting ? "spin" : undefined} aria-hidden="true" />
                  ) : <Camera size={24} aria-hidden="true" />}
                </span>
                {shutterLabel}
              </button>
              {isLive && (
                <button className="live-camera-control live-camera-stop" type="button" onClick={stopCamera}>
                  <span><X size={20} aria-hidden="true" /></span>
                  Stop camera
                </button>
              )}
            </div>
          </div>

          {error && <div className="live-scan-error" role="alert"><X size={16} /> {error}</div>}
          <div className="live-camera-privacy"><ShieldCheck size={16} aria-hidden="true" /> Photos stay in this browser.</div>
        </section>

        <section className="card live-result-card">
          <div className="card-head">
            <div><h2>Scan result</h2><p>{isCaptured ? "Example fields for identity review." : "Review identity fields here."}</p></div>
            <Badge>{isCaptured ? "Sample data" : "Awaiting photo"}</Badge>
          </div>
          {scanState === "captured" ? (
            <div className="live-result-fields">
              {[["Khmer name", "សុខ ដារ៉ា"], ["Latin name", "SOK DARA"], ["Date of birth", "12 MAR 1992"], ["Document number", "KH09184276"]].map(([label, value]) => (
                <label key={label}><span>{label}</span><input className={label === "Khmer name" ? "khmer" : ""} defaultValue={value} /></label>
              ))}
              <div className="live-match-summary"><Check size={16} /><div><strong>Example scan result</strong><span>Text recognition is unavailable in this preview.</span></div></div>
              <Button className="full-btn" disabled><FileText size={16} /> Find matching identities</Button>
            </div>
          ) : (
            <div className="empty-state live-result-empty">
              <span className="live-result-icon"><FileText size={26} aria-hidden="true" /></span>
              <strong>No document yet</strong>
              <span>Capture or upload a photo to continue.</span>
            </div>
          )}
        </section>
      </div>

      {historyOpen && (
        <div className="live-history-backdrop" onClick={() => setHistoryOpen(false)}>
          <aside
            className="live-history-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Scan history"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="live-history-header">
              <div><Clock3 size={22} /><div><h2>Scan history</h2><p>Recent document scans</p></div></div>
              <button className="live-history-close" type="button" onClick={() => setHistoryOpen(false)} aria-label="Close scan history">×</button>
            </div>
            <div className="live-history-list">
              {[
                ["SOK DARA", "Today, 10:42 AM", "98% confidence"],
                ["CHAN SOPHEAK", "Yesterday, 3:18 PM", "96% confidence"],
                ["KHEM RITHY", "12 Jun 2025, 9:05 AM", "94% confidence"],
              ].map(([name, date, confidence]) => (
                <button className="live-history-item" type="button" key={`${name}-${date}`}>
                  <span className="live-history-file"><FileText size={18} /></span>
                  <span><strong>{name}</strong><small>{date}</small></span>
                  <Badge tone="success">{confidence}</Badge>
                </button>
              ))}
            </div>
            <div className="live-history-footer"><span>Showing the last 3 scans</span></div>
          </aside>
        </div>
      )}

    </>
  );
}
