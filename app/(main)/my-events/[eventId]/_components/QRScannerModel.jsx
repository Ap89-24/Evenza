"use client";
import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertTriangle,
  Camera,
  CheckCircle,
  FlipHorizontal,
  Image as ImageIcon,
  IndianRupee,
  Keyboard,
  Loader2,
  MapPin,
  QrCode,
  RefreshCw,
  Search,
  UserCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { toast } from "sonner";
import { format } from "date-fns";

// Web Audio API beep sound generator
const playScanAudio = (type = "success") => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === "success") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } else if (type === "warning") {
      osc.type = "square";
      osc.frequency.setValueAtTime(320, ctx.currentTime);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    }
  } catch {
    // Audio context may be restricted before user gesture
  }
};

const triggerHaptic = (type = "success") => {
  try {
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      if (type === "success") {
        navigator.vibrate(100);
      } else {
        navigator.vibrate([150, 80, 150]);
      }
    }
  } catch {
    // ignore
  }
};

const GATE_PRESETS = ["Gate 1", "Gate 2", "Gate 3", "VIP Gate"];

const QRScannerModel = ({
  isOpen,
  onClose,
  eventId,
  eventTitle,
  userId,
  initialGate = "Gate 1",
}) => {
  // Navigation tabs: 'scan' | 'manual'
  const [activeTab, setActiveTab] = useState("scan");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [facingMode, setFacingMode] = useState("environment"); // back camera
  const [selectedGateOverride, setSelectedGateOverride] = useState(null);
  const [customGateMode, setCustomGateMode] = useState(false);
  const selectedGate = selectedGateOverride ?? (initialGate || "Gate 1");

  // Camera state (derived session key avoids synchronous setState inside effects)
  const [readySessionKey, setReadySessionKey] = useState(null);
  const [cameraErrorState, setCameraErrorState] = useState(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const scannerRef = useRef(null);
  const scanLockRef = useRef(false);

  // Manual entry & image scan state
  const [manualTicketCode, setManualTicketCode] = useState("");
  const [isSearchingManual, setIsSearchingManual] = useState(false);
  const [isScanningFile, setIsScanningFile] = useState(false);
  const fileInputRef = useRef(null);

  // Scanned / Loaded Attendee Data
  // step: 'idle' | 'scanned' | 'confirmed'
  const [scanStep, setScanStep] = useState("idle");
  const [scannedResult, setScannedResult] = useState(null);
  const [alreadyCheckedInInfo, setAlreadyCheckedInInfo] = useState(null);

  // Payment Collection State (for offline Pay-at-Venue tickets)
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [amountToCollect, setAmountToCollect] = useState(0);
  const [paymentNotes, setPaymentNotes] = useState("");
  const [isProcessingCheckIn, setIsProcessingCheckIn] = useState(false);

  // Direct Convex mutation so errors propagate into try/catch cleanly
  const checkInAttendee = useMutation(api.registrations.checkInAttendee);
  const recordFailedScanAttempt = useMutation(
    api.intelligence.recordFailedScanAttempt
  );

  const currentSessionKey = `${isOpen}-${activeTab}-${scanStep}-${facingMode}-${retryNonce}`;
  const showScannerReady =
    isOpen &&
    activeTab === "scan" &&
    scanStep === "idle" &&
    readySessionKey === currentSessionKey;
  const cameraError =
    cameraErrorState?.key === currentSessionKey ? cameraErrorState.message : null;

  // Safe scanner hardware cleanup (no React setState inside so it is safe to call inside useEffect)
  const stopScannerHardware = useCallback(async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear();
      } catch (err) {
        console.debug("Scanner stop/clear error:", err);
      }
      scannerRef.current = null;
    }
  }, []);

  const stopScanner = useCallback(async () => {
    await stopScannerHardware();
    setReadySessionKey(null);
  }, [stopScannerHardware]);

  // Reset to scanning next attendee
  const handleScanNext = () => {
    scanLockRef.current = false;
    setScannedResult(null);
    setAlreadyCheckedInInfo(null);
    setManualTicketCode("");
    setScanStep("idle");
    setPaymentNotes("");
    setReadySessionKey(null);
    setCameraErrorState(null);
    setRetryNonce((n) => n + 1);
  };

  // Process a detected QR code string
  const processQRCode = useCallback(
    async (code) => {
      if (!code || !code.trim() || scanLockRef.current) return;
      scanLockRef.current = true;
      const cleanCode = code.trim();

      // Pause camera while processing & displaying result
      await stopScanner();

      try {
        setIsProcessingCheckIn(true);

        const response = await checkInAttendee({
          qrCode: cleanCode,
          eventId: eventId,
          gateName: selectedGate,
          markAsPaid: false,
        });

        if (!response) {
          throw new Error("Could not verify ticket. Please try again.");
        }

        if (response.alreadyCheckedIn) {
          if (soundEnabled) playScanAudio("warning");
          triggerHaptic("warning");
          setAlreadyCheckedInInfo({
            checkedInAt: response.checkedInAt,
            registration: response.registration,
            event: response.event,
          });
          setScannedResult(response.registration);
          setScanStep("scanned");
          toast.warning("Attendee was ALREADY checked in!");
          return;
        }

        if (response.isCancelled) {
          if (soundEnabled) playScanAudio("warning");
          triggerHaptic("warning");
          toast.error("This registration was cancelled and cannot be admitted.");
          scanLockRef.current = false;
          setScanStep("idle");
          setRetryNonce((n) => n + 1);
          return;
        }

        if (response.success) {
          const reg = response.registration;
          setScannedResult(reg);
          setAmountToCollect(reg.amountDue || 0);

          const isPendingOfflinePay =
            reg.paymentStatus === "pay_at_venue" || reg.paymentStatus === "unpaid";

          if (isPendingOfflinePay && (reg.amountDue || 0) > 0) {
            if (soundEnabled) playScanAudio("warning");
            triggerHaptic("warning");
            setScanStep("scanned");
            toast.info(`Attendee checked in! ₹${reg.amountDue} payment due at venue.`);
          } else {
            if (soundEnabled) playScanAudio("success");
            triggerHaptic("success");
            setScanStep("confirmed");
            toast.success(`✓ ${reg.attendeeName} checked in successfully!`);
          }
        } else {
          throw new Error(response.message || "Failed to check in attendee.");
        }
      } catch (err) {
        const message = err?.message || "Failed to process ticket code.";
        if (eventId && cleanCode) {
          const lowerMsg = message.toLowerCase();
          const reason = lowerMsg.includes("different event")
            ? "wrong_event"
            : lowerMsg.includes("cancelled")
              ? "cancelled"
              : "invalid_qr";
          recordFailedScanAttempt({
            eventId,
            qrCode: cleanCode,
            gateName: selectedGate,
            reason,
          }).catch(() => {});
        }
        if (soundEnabled) playScanAudio("warning");
        triggerHaptic("warning");
        toast.error(message);
        scanLockRef.current = false;
        setScanStep("idle");
        setRetryNonce((n) => n + 1);
      } finally {
        setIsProcessingCheckIn(false);
      }
    },
    [
      checkInAttendee,
      eventId,
      recordFailedScanAttempt,
      selectedGate,
      soundEnabled,
      stopScanner,
    ]
  );

  // Confirm offline payment collected at venue gate
  const handleConfirmOfflinePayment = async () => {
    if (!scannedResult) return;
    try {
      setIsProcessingCheckIn(true);
      const res = await checkInAttendee({
        qrCode: scannedResult.qrCode,
        eventId: eventId,
        gateName: selectedGate,
        markAsPaid: true,
        amountPaid: Number(amountToCollect),
        paymentMethod: paymentMethod,
        paymentNotes:
          paymentNotes || `Collected at venue gate (${paymentMethod.toUpperCase()})`,
      });

      if (res?.success) {
        if (soundEnabled) playScanAudio("success");
        triggerHaptic("success");
        setScannedResult(res.registration);
        setScanStep("confirmed");
        toast.success(`✓ Payment of ₹${amountToCollect} recorded and attendee admitted!`);
      } else {
        toast.error(res?.message || "Could not record payment.");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to record payment.");
    } finally {
      setIsProcessingCheckIn(false);
    }
  };

  // Handle manual ticket ID submit
  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!manualTicketCode.trim()) {
      toast.error("Please enter a ticket ID or QR code text.");
      return;
    }
    setIsSearchingManual(true);
    await processQRCode(manualTicketCode.trim());
    setIsSearchingManual(false);
  };

  // Scan QR from uploaded image file (fallback when webcam is unavailable or blocked)
  const handleQrImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      setIsScanningFile(true);
      const { Html5Qrcode } = await import("html5-qrcode");
      const fileScanner = new Html5Qrcode("qr-file-temp-container");
      const decodedText = await fileScanner.scanFile(file, false);
      try {
        fileScanner.clear();
      } catch {
        // ignore
      }
      await processQRCode(decodedText);
    } catch (err) {
      console.error("QR file scan error:", err);
      toast.error("Could not detect a valid QR code in that image. Try cropping closer or use Manual Ticket ID.");
    } finally {
      setIsScanningFile(false);
    }
  };

  // Switch camera between environment (back) and user (front)
  const handleToggleCamera = async () => {
    await stopScanner();
    setCameraErrorState(null);
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  };

  // Camera initializer
  useEffect(() => {
    let isMounted = true;

    if (!isOpen || activeTab !== "scan" || scanStep !== "idle") {
      stopScannerHardware();
      return;
    }

    scanLockRef.current = false;
    const sessionKey = currentSessionKey;

    const initScanner = async () => {
      try {
        if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
          if (isMounted) {
            setCameraErrorState({
              key: sessionKey,
              message:
                "Camera API is unavailable in this browser context. Ensure HTTPS or localhost is used, or use Manual Ticket ID entry.",
            });
          }
          return;
        }

        // Pre-check camera permission with universal { video: true } and immediately stop probe stream
        let probeStream = null;
        try {
          probeStream = await navigator.mediaDevices.getUserMedia({ video: true });
        } catch (permErr) {
          console.warn("Camera access failed:", permErr);
          const permReason =
            typeof permErr === "string"
              ? permErr
              : permErr?.message || permErr?.name || "permission denied";
          if (isMounted) {
            setCameraErrorState({
              key: sessionKey,
              message: `Camera unavailable (${permReason}). Please allow camera access, upload a QR image, or switch to Manual Ticket ID.`,
            });
          }
          return;
        } finally {
          if (probeStream) {
            probeStream.getTracks().forEach((track) => track.stop());
          }
        }

        if (!isMounted) return;

        // Dynamically import html5-qrcode
        const { Html5Qrcode } = await import("html5-qrcode");
        if (!isMounted) return;

        const container = document.getElementById("qr-reader-container");
        if (!container) return;

        await stopScannerHardware();

        const config = {
          fps: 15,
        };

        const onDetected = (decodedText) => {
          if (isMounted && !scanLockRef.current) {
            processQRCode(decodedText);
          }
        };

        // Try explicit cameraId from getCameras() first (works reliably on desktop webcams & mobile)
        let started = false;
        let lastErr = null;
        try {
          const cameras = await Html5Qrcode.getCameras();
          if (cameras && cameras.length > 0 && isMounted) {
            const preferred =
              facingMode === "environment"
                ? cameras.find((c) => /back|rear|environment/i.test(c.label)) ||
                  cameras[cameras.length - 1]
                : cameras.find((c) => /front|user|face|integrated|webcam/i.test(c.label)) ||
                  cameras[0];

            const camScanner = new Html5Qrcode("qr-reader-container");
            scannerRef.current = camScanner;
            await camScanner.start(preferred.id, config, onDetected, () => {});
            started = true;
          }
        } catch (camErr) {
          console.warn("Camera ID start failed, falling back to facingMode:", camErr);
          lastErr = camErr;
          await stopScannerHardware();
        }

        // Fallback to facingMode (and opposite facingMode on desktop/single-cam devices)
        const fallbackModes =
          facingMode === "environment" ? ["environment", "user"] : ["user", "environment"];
        for (const mode of fallbackModes) {
          if (started || !isMounted) break;
          try {
            const fallbackScanner = new Html5Qrcode("qr-reader-container");
            scannerRef.current = fallbackScanner;
            await fallbackScanner.start({ facingMode: mode }, config, onDetected, () => {});
            started = true;
          } catch (facingErr) {
            lastErr = facingErr;
            await stopScannerHardware();
          }
        }

        if (!started) {
          const errDetail =
            typeof lastErr === "string"
              ? lastErr
              : lastErr?.message || lastErr?.name || "no usable video input device found";
          console.warn("Scanner startup fallback:", errDetail);
          if (isMounted) {
            setCameraErrorState({
              key: sessionKey,
              message: `Camera could not start (${errDetail}). You can retry, upload a QR image, or switch to Manual Ticket ID.`,
            });
          }
          return;
        }

        if (isMounted) {
          setReadySessionKey(sessionKey);
          setCameraErrorState(null);
        }
      } catch (err) {
        const errDetail =
          typeof err === "string"
            ? err
            : err?.message || err?.name || "device error";
        console.warn("Scanner startup warning:", errDetail);
        if (isMounted) {
          setCameraErrorState({
            key: sessionKey,
            message: `Unable to start camera (${errDetail}). Please retry, upload a QR image, or use Manual Ticket ID.`,
          });
        }
      }
    };

    const timer = setTimeout(() => {
      initScanner();
    }, 150);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      stopScannerHardware();
    };
  }, [
    isOpen,
    activeTab,
    scanStep,
    facingMode,
    currentSessionKey,
    stopScannerHardware,
    processQRCode,
  ]);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          stopScanner();
          setSelectedGateOverride(null);
          setCustomGateMode(false);
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md max-h-[92vh] overflow-y-auto bg-zinc-950 border border-zinc-800 text-zinc-100 p-5 rounded-2xl shadow-2xl">
        {/* Header */}
        <DialogHeader className="space-y-1 pb-2 border-b border-zinc-800/80">
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-white">
              <span className="p-1.5 rounded-lg bg-purple-600/20 text-purple-400 border border-purple-500/30">
                <QrCode className="w-5 h-5" />
              </span>
              Event Gate Check-In
            </DialogTitle>
            <div className="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-zinc-400 hover:text-white"
                onClick={() => setSoundEnabled(!soundEnabled)}
                title={soundEnabled ? "Mute scan sound" : "Enable scan sound"}
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
              </Button>
            </div>
          </div>
          {eventTitle && (
            <DialogDescription className="text-xs text-zinc-400 truncate">
              Scanning for: <span className="font-semibold text-zinc-200">{eventTitle}</span>
            </DialogDescription>
          )}
        </DialogHeader>

        {/* Entry Gate Selector (tracks per-gate bottleneck & security analytics) */}
        <div className="rounded-xl bg-zinc-900/80 border border-zinc-800 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-zinc-400 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-purple-400" />
              Active Scanner Gate:
            </span>
            <Badge
              variant="outline"
              className="text-[11px] border-purple-500/40 bg-purple-500/10 text-purple-300"
            >
              {selectedGate}
            </Badge>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {GATE_PRESETS.map((gate) => {
              const active = selectedGate === gate && !customGateMode;
              return (
                <button
                  key={gate}
                  type="button"
                  onClick={() => {
                    setCustomGateMode(false);
                    setSelectedGateOverride(gate);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors border ${
                    active
                      ? "bg-purple-600 text-white border-purple-500"
                      : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-zinc-200"
                  }`}
                >
                  {gate}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setCustomGateMode((prev) => !prev)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors border ${
                customGateMode || !GATE_PRESETS.includes(selectedGate)
                  ? "bg-purple-600/20 text-purple-300 border-purple-500/40"
                  : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-zinc-200"
              }`}
            >
              Custom
            </button>
          </div>
          {(customGateMode || !GATE_PRESETS.includes(selectedGate)) && (
            <Input
              value={selectedGate}
              maxLength={40}
              onChange={(e) => setSelectedGateOverride(e.target.value || "Gate 1")}
              placeholder="e.g. North Gate, Hall B..."
              className="h-8 text-xs bg-zinc-950 border-zinc-800 text-zinc-100"
            />
          )}
        </div>

        {/* View Mode Switching Tabs (when idle) */}
        {scanStep === "idle" && (
          <div className="flex rounded-lg bg-zinc-900 p-1 border border-zinc-800 text-xs mt-1">
            <button
              type="button"
              onClick={() => setActiveTab("scan")}
              className={`flex-1 py-1.5 px-3 rounded-md font-medium transition-all flex items-center justify-center gap-1.5 ${
                activeTab === "scan"
                  ? "bg-purple-600 text-white shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Camera className="w-3.5 h-3.5" /> Camera Scanner
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("manual")}
              className={`flex-1 py-1.5 px-3 rounded-md font-medium transition-all flex items-center justify-center gap-1.5 ${
                activeTab === "manual"
                  ? "bg-purple-600 text-white shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" /> Manual Ticket ID
            </button>
          </div>
        )}

        {/* ===================== VIEW 1: ACTIVE CAMERA SCANNER ===================== */}
        {scanStep === "idle" && activeTab === "scan" && (
          <div className="space-y-3 py-1">
            {cameraError ? (
              <div className="p-4 rounded-xl bg-red-950/40 border border-red-500/30 text-red-300 text-xs space-y-3 text-center">
                <AlertTriangle className="w-8 h-8 text-red-400 mx-auto" />
                <p>{cameraError}</p>
                <div className="flex flex-wrap gap-2 justify-center">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setCameraErrorState(null);
                      setRetryNonce((n) => n + 1);
                    }}
                    className="bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800 text-xs gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Retry Camera
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isScanningFile}
                    onClick={() => fileInputRef.current?.click()}
                    className="bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800 text-xs gap-1.5"
                  >
                    {isScanningFile ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5" />
                    )}
                    Scan QR Image
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveTab("manual")}
                    className="bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800 text-xs"
                  >
                    Manual Entry
                  </Button>
                </div>
              </div>
            ) : (
              <div className="relative overflow-hidden rounded-xl bg-black border border-zinc-800 min-h-[280px] flex items-center justify-center">
                {/* HTML5 QR code video inject container */}
                <div
                  id="qr-reader-container"
                  className="w-full overflow-hidden [&_video]:w-full [&_video]:rounded-xl"
                />

                {/* Laser animation and target box overlay when ready */}
                {showScannerReady && !isProcessingCheckIn && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="w-56 h-56 border-2 border-purple-500/60 rounded-2xl relative shadow-[0_0_20px_rgba(168,85,247,0.35)]">
                      <span className="absolute -top-1 -left-1 w-5 h-5 border-t-4 border-l-4 border-purple-400 rounded-tl-lg" />
                      <span className="absolute -top-1 -right-1 w-5 h-5 border-t-4 border-r-4 border-purple-400 rounded-tr-lg" />
                      <span className="absolute -bottom-1 -left-1 w-5 h-5 border-b-4 border-l-4 border-purple-400 rounded-bl-lg" />
                      <span className="absolute -bottom-1 -right-1 w-5 h-5 border-b-4 border-r-4 border-purple-400 rounded-br-lg" />
                      <div className="absolute left-2 right-2 h-0.5 bg-gradient-to-r from-transparent via-red-500 to-transparent shadow-[0_0_8px_#ef4444] animate-bounce" />
                    </div>
                  </div>
                )}

                {/* Loading indicator before camera fires or during verification */}
                {(!showScannerReady || isProcessingCheckIn) && !cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/90 gap-3">
                    <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
                    <span className="text-xs text-zinc-400 font-mono">
                      {isProcessingCheckIn ? "Verifying ticket & updating status..." : "Initializing device camera..."}
                    </span>
                  </div>
                )}

                {/* Camera Flip Button overlay */}
                {showScannerReady && !isProcessingCheckIn && (
                  <button
                    type="button"
                    onClick={handleToggleCamera}
                    className="absolute bottom-3 right-3 p-2 rounded-full bg-zinc-900/80 border border-zinc-700/80 text-zinc-200 hover:text-white backdrop-blur shadow-md"
                    title="Flip camera"
                  >
                    <FlipHorizontal className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            <div className="text-center text-xs text-zinc-400">
              Point camera at attendee&apos;s digital ticket or paper QR code.
            </div>
          </div>
        )}

        {/* ===================== VIEW 2: MANUAL TICKET ID INPUT ===================== */}
        {scanStep === "idle" && activeTab === "manual" && (
          <form onSubmit={handleManualSubmit} className="space-y-4 py-2">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-zinc-300">Enter Ticket ID or Code</label>
              <div className="relative">
                <Input
                  value={manualTicketCode}
                  onChange={(e) => setManualTicketCode(e.target.value.toUpperCase())}
                  placeholder="e.g. EVT-173829..."
                  className="bg-zinc-900 border-zinc-700 text-white pl-9 font-mono uppercase text-sm"
                  autoFocus
                />
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-3" />
              </div>
              <p className="text-[11px] text-zinc-500">
                Ticket code appears under the QR code on the attendee&apos;s ticket screen.
              </p>
            </div>

            <Button
              type="submit"
              disabled={isSearchingManual || isProcessingCheckIn || !manualTicketCode.trim()}
              className="w-full bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs h-10 gap-2"
            >
              {isSearchingManual || isProcessingCheckIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Verifying Ticket...
                </>
              ) : (
                <>
                  <UserCheck className="w-4 h-4" /> Look Up &amp; Check In
                </>
              )}
            </Button>

            <div className="pt-2 border-t border-zinc-800/80 text-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isScanningFile}
                onClick={() => fileInputRef.current?.click()}
                className="w-full bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800 text-xs gap-1.5"
              >
                {isScanningFile ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImageIcon className="w-3.5 h-3.5" />
                )}
                Or Upload QR Code Image to Check In
              </Button>
            </div>
          </form>
        )}

        {/* ===================== VIEW 3: SCANNED ATTENDEE CARD / PAYMENT STEP ===================== */}
        {scanStep === "scanned" && scannedResult && (
          <div className="space-y-4 py-1">
            {alreadyCheckedInInfo && (
              <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-red-400">
                  <AlertTriangle className="w-4 h-4" /> ALREADY CHECKED IN
                </div>
                <p>
                  This attendee was already admitted{" "}
                  {alreadyCheckedInInfo.checkedInAt ? (
                    <>
                      at{" "}
                      <span className="font-semibold text-white">
                        {format(alreadyCheckedInInfo.checkedInAt, "p, MMM d")}
                      </span>
                    </>
                  ) : (
                    "previously"
                  )}
                  . Do not allow duplicate entry without verification.
                </p>
              </div>
            )}

            {/* Attendee Details Card */}
            <div className="p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2 text-xs">
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white">{scannedResult.attendeeName}</h4>
                  <p className="text-zinc-400 text-[11px]">{scannedResult.attendeeEmail}</p>
                </div>
                <Badge className="bg-purple-950/60 text-purple-300 border border-purple-500/30 text-[10px] uppercase font-mono">
                  {scannedResult.ticketTypeName || "Standard Admission"}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800 text-[11px]">
                <div>
                  <span className="text-zinc-500 block">Quantity:</span>
                  <span className="font-semibold text-zinc-200">
                    {scannedResult.ticketQuantity || 1} Ticket(s)
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Ticket Code:</span>
                  <span className="font-mono text-zinc-300 truncate block">
                    {scannedResult.qrCode}
                  </span>
                </div>
              </div>
            </div>

            {/* Offline Pay-at-Venue Collection Section */}
            {(scannedResult.paymentStatus === "pay_at_venue" ||
              scannedResult.paymentStatus === "unpaid") &&
            (scannedResult.amountDue || 0) > 0 ? (
              <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-500/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-amber-400 font-bold text-xs uppercase tracking-wide">
                    <IndianRupee className="w-4 h-4" /> Offline Payment Due
                  </div>
                  <span className="text-lg font-extrabold text-amber-300">
                    ₹{scannedResult.amountDue}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  <label className="text-zinc-300 font-medium">Payment Method Received:</label>
                  <div className="grid grid-cols-3 gap-2">
                    {["cash", "upi", "other"].map((method) => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPaymentMethod(method)}
                        className={`py-1.5 rounded-lg border text-xs font-semibold uppercase transition-all ${
                          paymentMethod === method
                            ? "bg-amber-500 text-black border-amber-400 font-bold shadow-sm"
                            : "bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800"
                        }`}
                      >
                        {method}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  <label className="text-zinc-400 text-[11px]">Amount Collected (₹):</label>
                  <Input
                    type="number"
                    value={amountToCollect}
                    onChange={(e) => setAmountToCollect(e.target.value)}
                    className="bg-zinc-900 border-zinc-700 text-white h-9 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1 text-xs">
                  <label className="text-zinc-400 text-[11px]">Notes (Optional):</label>
                  <Input
                    type="text"
                    placeholder="e.g. Paid in cash at gate 1"
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    className="bg-zinc-900 border-zinc-700 text-white h-8 text-xs"
                  />
                </div>

                <Button
                  type="button"
                  onClick={handleConfirmOfflinePayment}
                  disabled={isProcessingCheckIn || Number(amountToCollect) <= 0}
                  className="w-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-black font-bold text-xs h-10 gap-2 shadow-lg"
                >
                  {isProcessingCheckIn ? (
                    <Loader2 className="w-4 h-4 animate-spin text-black" />
                  ) : (
                    <CheckCircle className="w-4 h-4 text-black" />
                  )}
                  Collect ₹{amountToCollect} &amp; Confirm Payment
                </Button>
              </div>
            ) : null}

            {/* Action Buttons */}
            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={handleScanNext}
                className="flex-1 bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800 text-xs h-9"
              >
                <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Scan Next Attendee
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={onClose}
                className="text-zinc-400 hover:text-white text-xs h-9"
              >
                Close
              </Button>
            </div>
          </div>
        )}

        {/* ===================== VIEW 4: SUCCESS CONFIRMATION ===================== */}
        {scanStep === "confirmed" && scannedResult && (
          <div className="py-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-500 text-emerald-400 flex items-center justify-center mx-auto shadow-[0_0_25px_rgba(16,185,129,0.3)] animate-pulse">
              <CheckCircle className="w-9 h-9" />
            </div>

            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white">Check-In Successful!</h3>
              <p className="text-sm font-semibold text-emerald-400">{scannedResult.attendeeName}</p>
              <p className="text-xs text-zinc-400">
                {scannedResult.ticketTypeName || "Standard Admission"} •{" "}
                {scannedResult.ticketQuantity || 1} Ticket(s)
              </p>
              <p className="text-[11px] text-emerald-400/90 font-mono">
                Status updated: Checked In &amp; Attended
              </p>
            </div>

            {scannedResult.paymentStatus === "paid_at_venue" && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs font-mono font-medium">
                ✓ Offline Payment Collected: ₹{scannedResult.amountPaid || scannedResult.amountDue} (
                {scannedResult.paymentMethodOffline?.toUpperCase() || "CASH"})
              </div>
            )}

            <div className="pt-2 flex flex-col gap-2">
              <Button
                type="button"
                onClick={handleScanNext}
                className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold text-xs h-11 gap-2 shadow-lg"
              >
                <Camera className="w-4 h-4" /> Scan Next Attendee
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="w-full bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800 text-xs h-9"
              >
                Done / Back to Dashboard
              </Button>
            </div>
          </div>
        )}
        {/* Hidden file input & scratch element for QR image decoding */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleQrImageUpload}
          className="hidden"
        />
        <div id="qr-file-temp-container" className="hidden" />
      </DialogContent>
    </Dialog>
  );
};

export default QRScannerModel;
