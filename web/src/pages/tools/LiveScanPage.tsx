import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  Clock3,
  FileText,
  History,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  StopCircle,
  UploadCloud,
  X,
} from "lucide-react";
import Button from "../../components/common/Button";
import Badge from "../../components/common/Badge";
import PageHeader from "../../components/common/PageHeader";

type ScanState = "idle" | "starting" | "live" | "captured" | "error";

export default function LiveScanPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [scanState, setScanState] = useState<ScanState>("idle");
  const [error, setError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanState("idle");
  };

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access is not supported in this browser. Use the upload option instead.");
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
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setScanState("live");
    } catch {
      setError("Camera permission was not granted. Allow camera access and try again.");
      setScanState("error");
    }
  };

  const captureDocument = () => {
    if (scanState !== "live") return;
    setScanState("captured");
    streamRef.current?.getTracks().forEach((track) => track.stop());
  };

  const resetScan = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setError("");
    setScanState("idle");
  };

  return (
    <>
      <PageHeader title="Live Scan" description="Capture a document and extract identity information in real time.">
        <Button variant="secondary" onClick={() => setHistoryOpen(true)}><History size={16} /> Scan history</Button>
      </PageHeader>

      <div className="live-scan-layout">
        <section className="card live-camera-card">
          <div className="card-head live-scan-card-head">
            <div>
              <h2>Capture document</h2>
              <p>Place the document inside the frame and keep it steady.</p>
            </div>
            <Badge tone={scanState === "live" ? "success" : "neutral"}>
              {scanState === "live" ? "Camera ready" : scanState === "captured" ? "Captured" : "Ready to scan"}
            </Badge>
          </div>

          <div className={`live-camera-view ${scanState === "live" ? "is-live" : ""}`}>
            {scanState === "live" && <video ref={videoRef} className="live-camera-video" playsInline muted />}
            {scanState === "captured" && (
              <div className="live-captured-state"><CheckCircle2 size={42} /><strong>Document captured</strong><span>Review the extracted information on the right.</span></div>
            )}
            {scanState !== "live" && scanState !== "captured" && (
              <div className="live-camera-placeholder"><Camera size={34} /><strong>Camera preview</strong><span>Start the camera to begin a live scan.</span></div>
            )}
            <div className="scan-frame" aria-hidden="true"><i /><i /><i /><i /></div>
            {scanState === "live" && <span className="camera-live-indicator"><span /> Live</span>}
          </div>

          {error && <div className="live-scan-error"><X size={16} /> {error}</div>}

          <div className="live-camera-actions">
            {scanState === "live" ? (
              <>
                <Button onClick={captureDocument}><ScanLine size={16} /> Capture document</Button>
                <Button variant="secondary" onClick={stopCamera}><StopCircle size={16} /> Stop camera</Button>
              </>
            ) : scanState === "captured" ? (
              <Button onClick={resetScan}><RefreshCw size={16} /> Scan another</Button>
            ) : (
              <Button onClick={startCamera} disabled={scanState === "starting"}>
                {scanState === "starting" ? <RefreshCw size={16} className="spin" /> : <Camera size={16} />}
                {scanState === "starting" ? "Starting camera..." : "Start camera"}
              </Button>
            )}
            <button className="live-secondary-action" type="button"><UploadCloud size={16} /> Upload instead</button>
          </div>
          <div className="privacy-callout"><ShieldCheck size={17} /><span>Images are encrypted during processing and removed after the session.</span></div>
        </section>

        <section className="card live-result-card">
          <div className="card-head">
            <div><h2>Scan result</h2><p>Review all fields before saving.</p></div>
            <Badge tone={scanState === "captured" ? "success" : "neutral"}>{scanState === "captured" ? "98% confidence" : "Awaiting scan"}</Badge>
          </div>
          {scanState === "captured" ? (
            <div className="live-result-fields">
              {[["Khmer name", "សុខ ដារ៉ា"], ["Latin name", "SOK DARA"], ["Date of birth", "12 MAR 1992"], ["Document number", "KH09184276"]].map(([label, value]) => (
                <label key={label}><span>{label}</span><input className={label === "Khmer name" ? "khmer" : ""} defaultValue={value} /></label>
              ))}
              <div className="live-match-summary"><Check size={16} /><div><strong>Ready for identity matching</strong><span>All required fields were detected.</span></div></div>
              <Button className="full-btn"><FileText size={16} /> Find matching identities</Button>
            </div>
          ) : (
            <div className="empty-state live-result-empty"><ScanLine size={34} /><strong>No document scanned</strong><span>Start the camera to extract identity data.</span></div>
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
