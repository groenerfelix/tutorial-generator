import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom"

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useArchiveMode } from "@/lib/archive-mode"

const Header: React.FC = () => {
    const navigate = useNavigate()
    const [open, setOpen] = useState(false)
    const { archiveMode } = useArchiveMode()

    const goTo = (url:string, sectionId:string) => {
        navigate(
            url,
            { replace: false }
        )
        setTimeout(
            () => {
                document
                    .getElementById(sectionId)
                    ?.scrollIntoView({ behavior: "smooth" })
            },
            20
        )
    }

    return (
        <header className="max-w-screen border-b border-border bg-background backdrop-blur sticky top-0 w-full z-100 px-8 py-2">
            <nav className="flex items-center justify-between">
                <Link to="" onClick={() => goTo("/", "hero")} className="text-sm font-semibold uppercase text-primary flex items-center transition-all hover:scale-98">
                    <span
                        role="img"
                        aria-label="Tutorial Generator logo"
                        className="mr-2 inline-block h-8 w-8 bg-primary"
                        style={{
                            WebkitMaskImage: "url(images/logo.avif)",
                            WebkitMaskRepeat: "no-repeat",
                            WebkitMaskSize: "contain",
                            WebkitMaskPosition: "center",
                            maskImage: "url(images/logo.avif)",
                            maskRepeat: "no-repeat",
                            maskSize: "contain",
                            maskPosition: "center",
                        }}
                    />
                    <span className="tracking-tighter">Tutorial Generator</span>
                </Link>
                <div className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
                    <Link to="" onClick={() => goTo("/", "how-it-works")} className="transition hover:text-foreground">
                        About
                    </Link>
                    <Separator orientation="vertical" />
                    <Link to="/catalog" onClick={() => goTo("/catalog", "start")} className="transition hover:text-foreground">
                        Explore Tutorials
                    </Link>
                    {!archiveMode && (
                        <>
                            <Separator orientation="vertical" />
                            <Button asChild variant="outline" className="px-4">
                                <Link to="/dashboard" className="transition hover:text-foreground">
                                    Dashboard
                                </Link>
                            </Button>
                        </>
                    )}
                </div>

                <button
                    onClick={() => setOpen(!open)}
                    aria-label={open ? "Close menu" : "Open menu"}
                    className="md:hidden p-2 rounded-md hover:bg-muted/40"
                >
                    {!open ? (
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                        </svg>
                    ) : (
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    )}
                </button>
            </nav>

            {open && (
                <div className="md:hidden border-t border-border bg-card/80 backdrop-blur px-6 pb-4">
                    <div className="text-center flex flex-col gap-3 pt-4 text-sm font-medium text-muted-foreground">
                        <Link to="/catalog" onClick={() => setOpen(false)} className="transition hover:text-foreground">
                            Explore Tutorials
                        </Link>
                        <Separator orientation="horizontal" />
                        <button onClick={() => { setOpen(false); goTo("/", "how-it-works") }} className="transition hover:text-foreground">
                            About
                        </button>
                        {!archiveMode && (
                            <>
                                <Separator orientation="horizontal" />
                                <Button asChild variant="outline">
                                    <Link to="/dashboard" onClick={() => setOpen(false)} className="transition hover:text-foreground">
                                        Dashboard
                                    </Link>
                                </Button>
                            </>
                        )}
                    </div>
                </div>
            )}
        </header>
    );
};

export default Header;
