import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom"

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

const Header: React.FC = () => {
    const navigate = useNavigate()
    const [open, setOpen] = useState(false)

    const goHowItWorks = () => {
        navigate(
            "/",
            { replace: false }
        )

        setTimeout(
            () => {
                document
                    .getElementById("how-it-works")
                    ?.scrollIntoView({ behavior: "smooth" })
            },
            20
        )
    }

    return (
        <header className="max-w-screen border-b border-border bg-card/60 backdrop-blur sticky top-0 w-full z-100">
            <nav className="mx-auto flex w-full items-center justify-between px-6 py-2">
                <Link to="/" className="text-sm font-semibold uppercase tracking-wide text-primary transition flex items-center">
                    <span
                        role="img"
                        aria-label="Tutorial Generator logo"
                        className="mr-2 inline-block h-8 w-8 bg-primary"
                        style={{
                            WebkitMaskImage: "url(images/logo.png)",
                            WebkitMaskRepeat: "no-repeat",
                            WebkitMaskSize: "contain",
                            WebkitMaskPosition: "center",
                            maskImage: "url(images/logo.png)",
                            maskRepeat: "no-repeat",
                            maskSize: "contain",
                            maskPosition: "center",
                        }}
                    />
                    <span className="tracking-tighter leading-tight">Tutorial Generator</span>
                </Link>
                <div className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
                    <Link to="/catalog" className="transition hover:text-foreground">
                        Explore Tutorials
                    </Link>
                    <Separator orientation="vertical" />
                    <Link to="" onClick={goHowItWorks} className="transition hover:text-foreground">
                        How it works
                    </Link>
                    <Separator orientation="vertical" />
                    <Button asChild variant="outline">
                        <Link to="/dashboard" className="transition hover:text-foreground">
                            Dashboard
                        </Link>
                    </Button>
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
                    <div className="flex flex-col gap-3 pt-4 text-sm font-medium text-muted-foreground">
                        <Link to="/catalog" onClick={() => setOpen(false)} className="transition hover:text-foreground">
                            Explore Tutorials
                        </Link>
                        <Separator orientation="horizontal" />
                        <button onClick={() => { setOpen(false); goHowItWorks() }} className="text-left transition hover:text-foreground">
                            How it works
                        </button>
                        <Separator orientation="horizontal" />
                        <Button asChild variant="outline">
                            <Link to="/dashboard" onClick={() => setOpen(false)} className="transition hover:text-foreground">
                                Dashboard
                            </Link>
                        </Button>
                    </div>
                </div>
            )}
        </header>
    );
};

export default Header;