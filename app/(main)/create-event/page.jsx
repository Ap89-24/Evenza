/* eslint-disable react-hooks/incompatible-library */
"use client";

import { api } from "@/convex/_generated/api";
import { useConvexMutation, useConvexQuery } from "@/hooks/use-convex-query";
import { useMutation } from "convex/react";
import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import React, { useMemo, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import z from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { City, State } from "country-state-city";
import UpgradeModal from "@/components/UpgradeModal";
import Image from "next/image";
import { UnsplashImagePicker } from "@/components/UnsplashImagePicker";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Building2, CalendarIcon, Crown, Loader2, Sparkle, UploadCloud, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CATEGORIES } from "@/lib/data";
import {
  EVENT_PLAN_TIERS,
  FREE_EVENT_LIMIT,
  getTierAttendeeLimit,
  tierHasCustomBranding,
  tierHasMultipleTicketTypes,
} from "@/lib/entitlements";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { AiEventGenerator } from "./_components/AiEventGenerator";


// HH:MM in 24h
const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const eventSchema = z.object({
  title: z.string().min(5, "Title must be at least 5 character long"),
  description: z
    .string()
    .min(20, "Description must be at least 20 character long"),
  category: z.string().min(1, "Please select a category"),

  startDate: z.date({ required_error: "Start date in require" }),
  endDate: z.date({ required_error: "End date in require" }),
  startTime: z.string().regex(timeRegex, "Start time must be HH:MM"),
  endTime: z.string().regex(timeRegex, "End time must be HH:MM"),

  locationType: z.enum(["physical", "online"]).default("physical"),
  venue: z.string().url("Must be a valid URL").optional().or(z.literal("")),
  address: z.string().optional(),
  city: z.string().min(1, "City is required"),
  state: z.string().optional(),

  capacity: z.number().min(1, "Capacity must be at least 1"),
  ticketType: z.enum(["free", "paid"]).default("free"),
  ticketPrice: z.number().optional(),
  coverImage: z.string().optional(),
  companyLogo: z.string().optional(),
  themeColor: z.string().default("#1e3a8a"),
});
const CreateEvent = () => {
  const router = useRouter();

  const [showImagePicker, setShowImagePicker] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoInputRef = useRef(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState("limit"); //limit or color......
  const [selectedPassId, setSelectedPassId] = useState("");

  // Check if user has legacy Pro plan or available per-event paid passes
  const { has } = useAuth();
  const { data: currentUser } = useConvexQuery(
    api.users.getCurrentUser
  );
  const { data: availablePasses = [] } = useConvexQuery(
    api.payments.mutations.getAvailableEventPasses
  );
  const hasPro = currentUser?.plan === "pro" || has?.({ plan: "pro" });
  const freeEventsCreated = currentUser?.freeEventsCreated || 0;
  const freeLimitReached = !hasPro && freeEventsCreated >= FREE_EVENT_LIMIT;

  const selectedPass = useMemo(() => {
    if (hasPro || availablePasses.length === 0) return null;
    if (selectedPassId) {
      return availablePasses.find((p) => String(p._id) === String(selectedPassId)) || null;
    }
    if (freeLimitReached) {
      return availablePasses[0];
    }
    return null;
  }, [hasPro, availablePasses, selectedPassId, freeLimitReached]);

  const activeTier = hasPro ? "business" : selectedPass?.tier || "free_launch";
  const maxCapacity = hasPro ? 1000 : getTierAttendeeLimit(activeTier);
  const hasColorAccess = hasPro || tierHasCustomBranding(activeTier);
  const hasMultiTicketAccess = hasPro || tierHasMultipleTicketTypes(activeTier);

  const [ticketTiers, setTicketTiers] = useState([
    { id: "regular", name: "Regular", price: 0, capacity: 50 },
  ]);

  const { mutate: createEvent, isLoading } = useConvexMutation(
    api.events.createEvent,
  );
  const generateUploadUrl = useMutation(api.events.generateUploadUrl);
  const getStorageUrl = useMutation(api.events.getStorageUrl);

  const handleAddTicketTier = () => {
    if (!hasMultiTicketAccess) {
      setUpgradeReason("tickets");
      setShowUpgradeModal(true);
      return;
    }
    setTicketTiers([
      ...ticketTiers,
      { id: `tier-${Date.now()}`, name: "VIP", price: 299, capacity: 50 },
    ]);
  };

  const handleRemoveTicketTier = (index) => {
    if (ticketTiers.length <= 1) return;
    setTicketTiers(ticketTiers.filter((_, i) => i !== index));
  };

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      locationType: "physical",
      ticketType: "free",
      capacity: 50,
      themeColor: "#1e3a8a",
      category: "",
      state: "",
      city: "",
      startTime: "",
      endTime: "",
      coverImage: "",
      companyLogo: "",
    },
  });

  const themeColor = watch("themeColor");
  const ticketType = watch("ticketType");
  const selectedState = watch("state");
  const startDate = watch("startDate");
  const endDate = watch("endDate");
  const coverImage = watch("coverImage");
  const companyLogo = watch("companyLogo");

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      toast.error("Please select a PNG, JPG, or WEBP image for your company logo.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Company logo must be under 5MB.");
      return;
    }

    try {
      setUploadingLogo(true);
      const uploadUrl = await generateUploadUrl();
      const uploadRes = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!uploadRes.ok) {
        throw new Error("Logo upload failed.");
      }

      const { storageId } = await uploadRes.json();
      const publicUrl = await getStorageUrl({ storageId });
      if (!publicUrl) {
        throw new Error("Could not resolve logo URL.");
      }

      setValue("companyLogo", publicUrl, { shouldDirty: true, shouldValidate: true });
      toast.success("Company logo uploaded!");
    } catch (err) {
      toast.error(err?.message || "Failed to upload company logo.");
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) {
        logoInputRef.current.value = "";
      }
    }
  };

  const IndianStates = State.getStatesOfCountry("IN");

  const cities = useMemo(() => {
    if (!selectedState) return [];
    const st = IndianStates.find((s) => s.name === selectedState);
    if (!st) return [];
    return City.getCitiesOfState("IN", st.isoCode);
  }, [selectedState, IndianStates]);

  //Color presets = show all for Professional/Business/Pro users and default for Free Launch/Starter....
  const colorPresets = [
    "#1e3a8a",

    ...(hasColorAccess
      ? [
          "#4c1d95",
          "#065f46",
          "#92400e",
          "#7f1d1d",
          "#831843",
          "#0c4a6e",
          "#22c55e",
          "#9333ea",
          "#d4af37",
          "#c2410c",
          "#3f6212",
          "#db2777",

          // 🌈 Premium Gradients
          "linear-gradient(135deg, #ff512f, #dd2476)",
          "linear-gradient(135deg, #667eea, #764ba2)",
          "linear-gradient(135deg, #00c6ff, #0072ff)",
          "linear-gradient(135deg, #11998e, #38ef7d)",
          "linear-gradient(135deg, #fc466b, #3f5efb)",
          "linear-gradient(135deg,#43cea2,#185a9d)",
          "linear-gradient(135deg,#f7971e,#ffd200)",
          "linear-gradient(135deg,#30cfd0,#330867)",
        ]
      : []),
  ];

  const handleColorClick = (color) => {
    if (color !== "#1e3a8a" && !hasColorAccess) {
      setUpgradeReason("color");
      setShowUpgradeModal(true);
      return;
    }
    setValue("themeColor", color);
  };

  const combineDateTime = (date , time) => {
     if(!date || !time) return null;
     const [hh , mm] = time.split(":").map(Number);

     const d = new Date(date);
     d.setHours(hh , mm , 0 , 0);
     return d;
  };

  const onSubmit = async (data) => {
    try {
      const start = combineDateTime(data.startDate , data.startTime);
      const end = combineDateTime(data.endDate , data.endTime);

      if(!start || !end){
        toast.error("Please choose valid event start and event end date & time.");
        return;
      }

      if(end.getTime() <= start.getTime()){
        toast.error("End date & time must be later than the start date & time.");
        return;
      }

      // Check event allocation limit for Free Launch users (first 2 free events unless using a paid pass)
      if (!hasPro && !selectedPass && freeLimitReached) {
        setUpgradeReason("limit");
        setShowUpgradeModal(true);
        return;
      }

      // Check capacity limit for selected tier
      if (data.capacity > maxCapacity) {
        setUpgradeReason("attendee");
        setShowUpgradeModal(true);
        toast.error(
          `${EVENT_PLAN_TIERS[activeTier]?.name || "Free Launch"} supports up to ${maxCapacity} attendees per event.`
        );
        return;
      }

      if (data.themeColor !== "#1e3a8a" && !hasColorAccess) {
        setUpgradeReason("color");
        setShowUpgradeModal(true);
        return;
      }

      await createEvent({
        title: data.title,
        description: data.description,
        category: data.category,
        tags: [data.category],

        startDate: start.getTime(),
        endDate: end.getTime(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,

        locationtype: data.locationType,
        venue: data.venue || undefined,
        address: data.address || undefined,
        city: data.city,
        state: data.state || undefined,
        country: "India",

        capacity: Math.min(data.capacity, maxCapacity),
        ticketType: data.ticketType,
        ticketPrice: data.ticketPrice || undefined,
        tickets: hasMultiTicketAccess && ticketTiers.length > 1 ? ticketTiers : undefined,
        coverImage: data.coverImage || undefined,
        companyLogo: data.companyLogo || undefined,
        themeColor: hasColorAccess ? data.themeColor : "#1e3a8a",
        eventTier: hasPro ? undefined : activeTier,
        eventPassId: selectedPass?._id || undefined,
      });

      toast.success("Your event is live! 🎉");
      router.push("/my-events");
    } catch (error) {
      toast.error(error.message || "Failed to create event. Please try again.");
    }
  };

  const handleAiGenerate = (generatedData) => {
    if (!generatedData) return;

    if (generatedData.title) {
      setValue("title", generatedData.title, { shouldValidate: true, shouldDirty: true });
    }
    if (generatedData.description) {
      setValue("description", generatedData.description, { shouldValidate: true, shouldDirty: true });
    }
    if (generatedData.category) {
      const matchedCat = CATEGORIES.find(
        (c) => c.id.toLowerCase() === String(generatedData.category).toLowerCase().trim()
      );
      if (matchedCat) {
        setValue("category", matchedCat.id, { shouldValidate: true, shouldDirty: true });
      }
    }

    if (generatedData.suggestedCapacity) {
      const rawCap = Number(generatedData.suggestedCapacity) || 50;
      const safeCap = Math.max(1, Math.min(rawCap, maxCapacity));
      setValue("capacity", safeCap, { shouldValidate: true, shouldDirty: true });
    }

    if (generatedData.suggestedTicketType) {
      const tType = generatedData.suggestedTicketType === "paid" ? "paid" : "free";
      setValue("ticketType", tType, { shouldValidate: true, shouldDirty: true });
      if (tType === "paid" && generatedData.suggestedTicketPrice) {
        setValue("ticketPrice", Number(generatedData.suggestedTicketPrice), {
          shouldValidate: true,
          shouldDirty: true,
        });
      }
    }

    if (generatedData.locationType) {
      setValue(
        "locationType",
        generatedData.locationType === "online" ? "online" : "physical",
        { shouldValidate: true, shouldDirty: true }
      );
    }

    if (generatedData.address) {
      setValue("address", generatedData.address, { shouldValidate: true, shouldDirty: true });
    }

    // Match State & City against country-state-city India dataset
    if (generatedData.state) {
      const rawState = String(generatedData.state).toLowerCase().trim();
      const matchedState =
        IndianStates.find((s) => s.name.toLowerCase() === rawState) ||
        IndianStates.find((s) => s.name.toLowerCase().includes(rawState));

      if (matchedState) {
        setValue("state", matchedState.name, { shouldValidate: true, shouldDirty: true });

        if (generatedData.city) {
          const stateCities = City.getCitiesOfState("IN", matchedState.isoCode);
          const cityAliases = {
            bangalore: "bengaluru",
            bombay: "mumbai",
            madras: "chennai",
            calcutta: "kolkata",
            gurgaon: "gurugram",
            trivandrum: "thiruvananthapuram",
            cochin: "kochi",
            pondicherry: "puducherry",
            banaras: "varanasi",
            baroda: "vadodara",
            mysore: "mysuru",
            mangalore: "mangaluru",
          };
          const rawCity = String(generatedData.city).toLowerCase().trim();
          const normalizedCity = cityAliases[rawCity] || rawCity;

          const matchedCity =
            stateCities.find((c) => c.name.toLowerCase() === normalizedCity) ||
            stateCities.find((c) => c.name.toLowerCase() === rawCity) ||
            stateCities.find((c) => c.name.toLowerCase().includes(normalizedCity));

          if (matchedCity) {
            setValue("city", matchedCity.name, { shouldValidate: true, shouldDirty: true });
          }
        }
      }
    }

    // Dates & Times
    const parseLocalDate = (dateStr) => {
      if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
      const d = new Date(`${dateStr}T00:00:00`);
      return Number.isNaN(d.getTime()) ? null : d;
    };

    const parsedStart = parseLocalDate(generatedData.suggestedStartDate);
    const parsedEnd = parseLocalDate(generatedData.suggestedEndDate);
    if (parsedStart) {
      setValue("startDate", parsedStart, { shouldValidate: true, shouldDirty: true });
      setValue(
        "endDate",
        parsedEnd && parsedEnd >= parsedStart ? parsedEnd : parsedStart,
        { shouldValidate: true, shouldDirty: true }
      );
    }

    if (generatedData.suggestedStartTime && timeRegex.test(generatedData.suggestedStartTime)) {
      setValue("startTime", generatedData.suggestedStartTime, { shouldValidate: true, shouldDirty: true });
    }
    if (generatedData.suggestedEndTime && timeRegex.test(generatedData.suggestedEndTime)) {
      setValue("endTime", generatedData.suggestedEndTime, { shouldValidate: true, shouldDirty: true });
    }

    toast.success("All event details filled by AI! Review and customize as needed.");
  };

  return (
    <div
      style={{ background: themeColor }}
      className="min-h-screen transition-colors duration-300 px-6 py-8 -mt-6 lg:rounded-md"
    >
      <div className="max-w-6xl mx-auto flex flex-col gap-5 md:flex-row justify-between mb-10">
        <div>
          <h1 className="text-5xl font-bold">Create Event</h1>
          {!hasPro && (
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>
                Free Launch: {Math.min(freeEventsCreated, FREE_EVENT_LIMIT)}/{FREE_EVENT_LIMIT} events used
              </span>
              {availablePasses.length > 0 && (
                <Badge variant="outline" className="border-emerald-400/50 text-emerald-300 text-[11px]">
                  {availablePasses.length} Paid Pass{availablePasses.length > 1 ? "es" : ""} Ready
                </Badge>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setUpgradeReason("limit");
                  setShowUpgradeModal(true);
                }}
                className="h-6 px-2.5 text-[11px] border-purple-400/40 bg-purple-950/30 text-purple-200 hover:bg-purple-900/50"
              >
                {selectedPass
                  ? `Active Pass: ${EVENT_PLAN_TIERS[selectedPass.tier]?.name}`
                  : "Buy Event Pass (₹299+)"}
              </Button>
            </div>
          )}
        </div>

        {/* AI Event Creator.... */}
        <AiEventGenerator onEventGenerated={handleAiGenerate} />
      </div>

      <div className="max-w-6xl mx-auto grid md:grid-cols-[320px_1fr] gap-10">
        {/* Left -- themeColor + image */}
        <div className="space-y-6">
          <div
            className="aspect-square w-full rounded-xl overflow-hidden flex items-center justify-center cursor-pointer border"
            onClick={() => setShowImagePicker(true)}
          >
            {coverImage ? (
              <Image
                src={coverImage}
                alt="cover image"
                className="w-full h-full object-cover"
                width={500}
                height={500}
                priority
              />
            ) : (
              <span className="opacity-50 text-sm">
                Click to add cover image
              </span>
            )}
          </div>

          {/* Optional Company Logo Field */}
          <div className="space-y-2.5 rounded-xl border border-white/15 bg-black/15 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-sm font-medium">Company / Host Logo</Label>
              <span className="text-[11px] opacity-70">Optional</span>
            </div>

            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                disabled={uploadingLogo}
                aria-label="Upload company logo"
                className="w-16 h-16 rounded-full border-2 border-dashed border-white/30 bg-black/25 flex items-center justify-center overflow-hidden shrink-0 hover:border-white/60 transition-colors"
              >
                {uploadingLogo ? (
                  <Loader2 className="w-5 h-5 animate-spin text-white/80" />
                ) : companyLogo ? (
                  <Image
                    src={companyLogo}
                    alt="Company logo preview"
                    width={64}
                    height={64}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Building2 className="w-6 h-6 opacity-60" />
                )}
              </button>

              <div className="flex-1 min-w-0 space-y-1.5">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={uploadingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="h-8 text-xs gap-1.5"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    {companyLogo ? "Change Logo" : "Upload Logo"}
                  </Button>
                  {companyLogo && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={uploadingLogo}
                      onClick={() => setValue("companyLogo", "", { shouldDirty: true })}
                      className="h-8 px-2 text-xs text-red-300 hover:text-red-200 hover:bg-red-950/40"
                    >
                      <X className="w-3.5 h-3.5 mr-1" /> Remove
                    </Button>
                  )}
                </div>
                <p className="text-[11px] opacity-70">
                  PNG, JPG or WEBP (max 5MB). Shown as a circle on your event page.
                </p>
              </div>
            </div>
          </div>

          {!hasPro && (
            <div className="rounded-xl border border-white/15 bg-black/20 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold uppercase tracking-wider text-purple-200">
                  Event Plan Selection
                </Label>
                <span className="text-[11px] text-emerald-300 font-medium">
                  Max {maxCapacity} attendees
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {!freeLimitReached && (
                  <button
                    type="button"
                    onClick={() => setSelectedPassId("")}
                    className={`px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
                      !selectedPass
                        ? "border-purple-400 bg-purple-600/30 text-white font-semibold"
                        : "border-white/15 bg-black/25 text-gray-300 hover:border-white/40"
                    }`}
                  >
                    Free Launch (₹0)
                  </button>
                )}
                {availablePasses.map((pass) => {
                  const isActive = String(selectedPass?._id) === String(pass._id);
                  const tierLabel = EVENT_PLAN_TIERS[pass.tier]?.name || pass.tier;
                  return (
                    <button
                      key={pass._id}
                      type="button"
                      onClick={() => setSelectedPassId(String(pass._id))}
                      className={`px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
                        isActive
                          ? "border-emerald-400 bg-emerald-600/30 text-white font-semibold"
                          : "border-white/15 bg-black/25 text-gray-300 hover:border-white/40"
                      }`}
                    >
                      {tierLabel} Pass
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setUpgradeReason("limit");
                    setShowUpgradeModal(true);
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs border border-dashed border-purple-300/50 text-purple-200 hover:bg-purple-950/40"
                >
                  + Buy Pass (₹299+)
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm">Theme Color</Label>
              {!hasColorAccess && (
                <Badge variant="secondary" className="text-xs gap-1">
                  <Crown className="w-4 h-5" />
                  Professional ✨
                </Badge>
              )}
            </div>

            <div className="flex gap-1 flex-wrap">
              {colorPresets.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`w-10 h-10 rounded-full border-2 transition-all ${!hasColorAccess && color !== "#1e3a8a" ? "opacity-40 cursor-not-allowed" : "hover:scale-110"}`}
                  style={{
                    background: color,
                    borderColor: themeColor === color ? "white" : "transparent",
                  }}
                  onClick={() => handleColorClick(color)}
                  title={
                    !hasColorAccess && color !== "#1e3a8a"
                      ? "Unlock custom colors with Professional (₹799/event)"
                      : ""
                  }
                />
              ))}

              {!hasColorAccess && (
                <button
                  type="button"
                  onClick={() => {
                    setUpgradeReason("color");
                    setShowUpgradeModal(true);
                  }}
                  className="w-10 h-10 rounded-full border-2 border-dashed border-purple-300 flex items-center justify-center hover:border-purple-500 transition-all"
                  title="Unlock custom colors with Professional (₹799/event)"
                >
                  <Sparkle className="w-5 h-5 text-purple-500" />
                </button>
              )}
            </div>
            {!hasColorAccess && (
              <p className="text-xs text-muted-foreground">
                Upgrade to Professional (₹799/event) to unlock custom theme colors
              </p>
            )}
          </div>
        </div>

        {/* Right -- Form */}
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
          <div className="grid gap-3">
             <Label className="text-sm font-bold">Event Name</Label>
            <Input
              {...register("title")}
              placeholder="Event Name"
              className="text-3xl font-bold bg-transparent border-none focus-visible:ring-2 focus-visible:border-white"
            />
            {errors.title && (
              <p className="text-sm text-red-400 mt-1">
                {errors.title.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label className="text-sm font-bold">Start</Label>

              <div className="grid grid-cols-[1fr_auto] gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className="w-full justify-between"
                    >
                      {startDate ? format(startDate, "PPP") : "Pick Date"}
                      <CalendarIcon className="w-4 h-4 opacity-60" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="p-0">
                    <Calendar
                      mode="single"
                      selected={startDate}
                      onSelect={(date) => setValue("startDate", date)}
                    />
                  </PopoverContent>
                </Popover>
                <Input
                  type="time"
                  {...register("startTime")}
                  placeholder="HH:MM"
                />
              </div>
              {(errors.startDate || errors.startTime) && (
                <p className="text-sm text-red-400">
                  {errors.startDate?.message || errors.startTime?.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-bold">End</Label>

              <div className="grid grid-cols-[1fr_auto] gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className="w-full justify-between"
                    >
                      {endDate ? format(endDate, "PPP") : "Pick Date"}
                      <CalendarIcon className="w-4 h-4 opacity-60" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="p-0">
                    <Calendar
                      mode="single"
                      selected={endDate}
                      onSelect={(date) => setValue("endDate", date)}
                      disabled={(date) => date < (startDate || new Date())}
                    />
                  </PopoverContent>
                </Popover>
                <Input
                  type="time"
                  {...register("endTime")}
                  placeholder="HH:MM"
                />
              </div>
              {(errors.endDate || errors.endTime) && (
                <p className="text-sm text-red-400">
                  {errors.endDate?.message || errors.endTime?.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-bold">Category</Label>

            <Controller
              control={control}
              name="category"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select Category" />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.icon} {cat.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />

            {errors.category && (
              <p className="text-sm text-red-400">{errors.category.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-bold">Location</Label>

            <div className="grid grid-cols-2 gap-4">
              <Controller
                control={control}
                name="state"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(val) => {
                      field.onChange(val);
                      setValue("city", "");
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select State" />
                    </SelectTrigger>
                    <SelectContent>
                      {IndianStates.map((s) => (
                        <SelectItem key={s.isoCode} value={s.name}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />

              <Controller
                control={control}
                name="city"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={!selectedState}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue
                        placeholder={
                          selectedState ? "Select City" : "Select State First"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {cities.map((c) => (
                        <SelectItem key={c.name} value={c.name}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="space-y-2 mt-6">
              <Label className="text-sm font-bold">Venue Details</Label>

              <Input
              {...register("venue")}
              placeholder="Venue link (Google map link)"
              type="url"
              />

              {errors.venue && (
                <p className="text-sm text-red-400">{errors.venue.message}</p>
              )}

              <Input
              {...register("address")}
              placeholder="Full address / street / building(optional)"
              />
            </div>

            {/* Description */}
            <div className="space-y-2">
               <Label className="text-sm font-bold">Description</Label>
               <Textarea
               {...register("description")}
               placeholder="Tell people about your event...."
               row={5}
               />
               {errors.description && (
                <p className="text-sm text-red-400">
                  {errors.description.message}
                </p>
               )}
            </div>

            <div className="space-y-3">
              <Label className="text-sm font-bold">Tickets</Label>
              
              <div className="flex items-center gap-6">
             <label className="flex items-center gap-2">

             <input
             type="radio"
             value="free"
             {...register("ticketType")}
             />
             Free
             </label>

             <label className="flex items-center gap-2">
               <input type="radio" value="paid" {...register("ticketType")} />{" "}
               Paid
             </label>
             </div>
            </div>
            {ticketType === "paid" && (
              <Input 
              type="number"
              placeholder="Ticket Price in  ₹"
              {...register("ticketPrice" , {valueAsNumber: true})}
              />
            )}
          </div>

          <div className="space-y-2">
             <Label className="text-sm font-bold">Capacity</Label>
             <Input
             type="number"
             {...register("capacity" , {valueAsNumber: true})}
             placeholder="Ex: 100"
             />
             {errors.capacity && (
              <p className="text-sm text-red-400">{errors.capacity.message}</p>
             )}
          </div>

          <Button
          type="submit"
          disabled={isLoading || uploadingLogo}
          className="w-full py-6 text-lg rounded-xl"
          >
            {isLoading ? (
              <>
              <Loader2 className="w-5 h-5 mr-2 animate-spin" /> Creating....
              </>
            ) : (
              "Create Event"
            )}
          </Button>
        </form>
      </div>

      {/* Unsplash picker */}
      {showImagePicker && (
        <UnsplashImagePicker
          IsOpen={showImagePicker}
          OnClose={() => setShowImagePicker(false)}
          OnSelect={(url) => {
            setValue("coverImage", url);
            setShowImagePicker(false);
          }}
        />
      )}

      {/* Upgrade modal */}

      <UpgradeModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        trigger={upgradeReason}
        onPassPurchased={(res) => {
          if (res?.passId) {
            setSelectedPassId(String(res.passId));
          }
        }}
      />
    </div>
  );
};

export default CreateEvent;
