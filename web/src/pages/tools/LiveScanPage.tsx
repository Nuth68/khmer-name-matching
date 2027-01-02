import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  Camera,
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
import { useAuth } from "../../context/AuthContext";

type ScanState = "idle" | "starting" | "live" | "captured" | "error";
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
const MAX_OCR_PIXELS = 8_000_000;

async function preparePhoto(file: File): Promise<File> {
  if (!["image/jpeg", "image/png"].includes(file.type) || file.size > MAX_SOURCE_BYTES) {
    throw new Error("Choose a PNG or JPEG photo up to 25 MB.");
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Could not open this photo. Choose a valid PNG or JPEG image.");
  }
  try {
    if (file.size <= MAX_UPLOAD_BYTES && bitmap.width * bitmap.height <= MAX_OCR_PIXELS) return file;

    const scale = Math.min(1, Math.sqrt(MAX_OCR_PIXELS / (bitmap.width * bitmap.height)));
    let width = Math.max(1, Math.floor(bitmap.width * scale));
    let height = Math.max(1, Math.floor(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare this photo for scanning.");

    for (let attempt = 0; attempt < 5; attempt++) {
      canvas.width = width;
      canvas.height = height;
      context.fillStyle = "white";
      context.fillRect(0, 0, width, height);
      context.drawImage(bitmap, 0, 0, width, height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.85));
      if (blob && blob.size <= MAX_UPLOAD_BYTES) {
        return new File([blob], "scan.jpg", { type: "image/jpeg" });
      }
      width = Math.max(1, Math.floor(width * 0.75));
      height = Math.max(1, Math.floor(height * 0.75));
    }
    throw new Error("Could not reduce this photo below 5 MB. Try another image.");
  } finally {
    bitmap.close();
  }
}

export default function LiveScanPage() {
  const { accessToken } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const [scanState, setScanState] = useState<ScanState>("idle");
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [ocrText, setOcrText] = useState<string | null>(null);
  const [storedAssetId, setStoredAssetId] = useState<string | null>(null);
  const [isRecognizing, setIsRecognizing] = useState(false);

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
    requestRef.current?.abort();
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

  const recognize = async (file: File) => {
    if (file.size > MAX_SOURCE_BYTES || !["image/jpeg", "image/png"].includes(file.type)) {
      setError("Choose a PNG or JPEG photo up to 25 MB.");
      return;
    }
    if (!accessToken) {
      setError("Sign in to scan a document.");
      return;
    }
    requestRef.current?.abort();
    releaseCamera();
    setPreview(URL.createObjectURL(file));
    setScanState("captured");
    setOcrText(null);
    setStoredAssetId(null);
    setError("");
    setIsRecognizing(true);
    const controller = new AbortController();
    requestRef.current = controller;
    try {
      const prepared = await preparePhoto(file);
      if (controller.signal.aborted) return;
      const form = new FormData();
      form.append("file", prepared);
      const response = await fetch("/api/v1/scans/ocr", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
        body: form,
        signal: controller.signal,
      });
      const body = await response.json().catch(() => null) as {
        data?: { text?: string | null; ocrError?: string | null; scanAssetId?: string };
        error?: { message?: string };
      } | null;
      if (!response.ok || !body?.data?.scanAssetId) {
        throw new Error(body?.error?.message ?? "Could not save the photo. Try again.");
      }
      if (requestRef.current !== controller) return;
      setStoredAssetId(body.data.scanAssetId);
      if (body.data.ocrError) throw new Error(body.data.ocrError);
      if (typeof body.data.text !== "string") throw new Error("Text recognition failed. Try another photo.");
      setOcrText(body.data.text);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Text recognition failed.");
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setIsRecognizing(false);
      }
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
    frame.toBlob(blob => {
      if (blob) void recognize(new File([blob], "capture.jpg", { type: "image/jpeg" }));
      else setError("Could not capture the image. Try again.");
    }, "image/jpeg", 0.9);
  };

  const uploadImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    void recognize(file);
  };

  const handlePreviewError = () => {
    requestRef.current?.abort();
    requestRef.current = null;
    setIsRecognizing(false);
    setOcrText(null);
    setStoredAssetId(null);
    setPreview("");
    setError("Could not open this image. Try a JPG, PNG, or WebP file.");
    setScanState("error");
  };

  const resetScan = () => {
    requestRef.current?.abort();
    requestRef.current = null;
    releaseCamera();
    setPreview("");
    setOcrText(null);
    setStoredAssetId(null);
    setIsRecognizing(false);
    setError("");
    setScanState("idle");
  };

  const isLive = scanState === "live";
  const isStarting = scanState === "starting";
  const isCaptured = scanState === "captured";
  const showResult = isCaptured && !isRecognizing;
  const shutterLabel = isLive
    ? "Capture"
    : isCaptured ? "Scan again" : isStarting ? "Starting camera…" : "Start camera";

  return (
    <>
      <PageHeader title={showResult ? "Scan result" : "Live Scan"} description="Capture or upload a photo of an identity document." />

      {showResult ? (
        <section className="card live-result-page" aria-label="Scan result">
          <div className="live-result-page-header">
            <div>
              <h2>Document review</h2>
              <p>Review recognized text against the photo.</p>
            </div>
            <div className="live-result-page-actions">
              {storedAssetId && <Badge>Saved privately</Badge>}
              <Badge>{error ? "OCR failed" : "OCR complete"}</Badge>
              <Button variant="secondary" onClick={resetScan}><RefreshCw size={16} /> New scan</Button>
            </div>
          </div>
          <div className="live-result-page-content">
            <div className="live-result-photo">
              <img src={preview} alt="Scanned document" onError={handlePreviewError} />
            </div>
            <div className="live-result-text">
              {error && <div className="live-scan-error" role="alert"><X size={16} /> {error}</div>}
              {ocrText !== null && (
                <div className="live-ocr-result">
                  <label htmlFor="live-ocr-text">Recognized text</label>
                  <textarea id="live-ocr-text" value={ocrText} readOnly rows={16} className="khmer" />
                  <p>{ocrText ? "Check every detail against the image before using it." : "No readable text was found. Try a clearer photo of printed Khmer or English text; handwriting may not be recognized."}</p>
                </div>
              )}
            </div>
          </div>
        </section>
      ) : (
      <div className="live-scan-layout">
        <section className="live-camera-card" aria-label="Document camera">
          <div className={`live-camera-view ${isLive ? "is-live" : ""}`}>
            <div className="live-camera-top">
              <span className="live-document-chip"><IdCard size={16} aria-hidden="true" /> Document</span>
              <span className="live-camera-status" role="status">
                {isLive && <span className="live-camera-dot" />}
                {isLive ? "Live" : isRecognizing ? "Recognizing text" : isCaptured ? "Preview" : isStarting ? "Connecting" : "Camera off"}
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
              <input ref={fileInputRef} type="file" accept="image/jpeg,image/png" onChange={uploadImage} hidden />
              <button className="live-camera-control live-camera-upload" type="button" onClick={() => fileInputRef.current?.click()} disabled={isStarting || isRecognizing}>
                <span><ImagePlus size={20} aria-hidden="true" /></span>
                Upload photo
              </button>
              <button className="live-camera-control live-shutter" type="button" onClick={isLive ? captureDocument : isCaptured ? resetScan : startCamera} disabled={isStarting || isRecognizing}>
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
          <div className="live-camera-privacy"><ShieldCheck size={16} aria-hidden="true" /> Scanned photos are stored privately in Cloudinary.</div>
        </section>

      </div>
      )}
    </>
  );
}
