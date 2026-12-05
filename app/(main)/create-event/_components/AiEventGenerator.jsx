"use client";
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Sparkle, Sparkles } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { toast } from "sonner";

export function AiEventGenerator({ onEventGenerated }) {
    const { getToken } = useAuth();

    const [isOpen , setIsOpen] = useState(false);
    const [prompt , setPrompt] = useState("");
    const [loading , setLoading] = useState(false);

    const generateEvent = async() => {
        if(!prompt.trim()){
            toast.error("Please describe your event");
            return;
        }
        setLoading(true);

        try {
            const token = await getToken().catch(() => null);
            const headers = {
                "Content-Type": "application/json",
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            };

            const response = await fetch("/api/generate-event" , {
                method: "POST",
                credentials: "include",
                headers,
                body: JSON.stringify({prompt}),
            });

            const data = await response.json();
            if (!response.ok || data?.error || !data?.title) {
                if (response.status === 401) {
                    toast.error("Your session expired. Please refresh or sign in again.");
                    return;
                }
                throw new Error(data?.error || "Failed to generate event details.");
            }

            onEventGenerated(data);
            toast.success("Event details generated! Review and customize below 🎉🎉");
            setIsOpen(false);
            setPrompt("");
        } catch (error) {
            toast.error(error?.message || "Failed to generate Event. Please try again.");
            console.warn("AI event generation error:", error?.message || error);
        }
        finally{
            setLoading(false);
        }
    };
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogTrigger asChild>
          <Button variant="outline" className="gap-2">
           {/* // <Sparkles className="w-5 h-5" /> */}
           ✨ Generate with AI ✨
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-purple-500" />
                AI Event Creator
            </DialogTitle>
            <DialogDescription>
              Describe your event idea and let AI create the details for you.
            </DialogDescription>
          </DialogHeader>
            <div className="space-y-4">
                <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Example: A tech meetup of React 19 for developers in Bangalore. It should cover new features like Actions and use hook improvements...."
                rows={10}
                className="resize-none"
                />

                <div className="flex gap-2" >
                  <Button
                  variant="outline"
                  onClick={() => setIsOpen(false)}
                  className="flex-1"
                  >
                  Cancel
                  </Button>

                  <Button
                  onClick={generateEvent}
                  disabled={loading || !prompt.trim()}
                  className="flex-1 gap-2"
                  >
                  {loading ? (
                    <>
                    <Loader2 className="w-5 h-5 animate-spin"/>
                    Generating....
                    </>
                  ) : (
                    <>
                    <Sparkles className="w-5 h-5"/>
                    Generate
                    </>
                  )}
                  </Button>
                </div>

            </div>
        </DialogContent>
    </Dialog>
  )
}

