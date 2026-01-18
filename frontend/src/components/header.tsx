import React from "react";
import { Link, useNavigate } from "react-router-dom"

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

const Header: React.FC = () => {
    const navigate = useNavigate()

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
        <header className="border-b border-border bg-card/60 backdrop-blur sticky top-0 w-full z-100">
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
                    <span className="tracking-tighter">Tutorial Generator</span>
                </Link>
                <div className="flex items-center gap-6 text-sm font-medium text-muted-foreground">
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
            </nav>
        </header>
    );
};

export default Header;