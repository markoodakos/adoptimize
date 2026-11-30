import logoDark from "@/assets/brand/adoptimize_logo_dark.svg";

interface AuthLayoutProps {
  children: React.ReactNode;
}

// Login, signup, forgot and reset password: logo and form, centered on the page background.
const AuthLayout = ({ children }: AuthLayoutProps) => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-8">
      <div className="w-full max-w-[400px]">
        <img
          src={logoDark}
          alt="AdOptimize"
          className="h-8 w-auto object-contain mb-8"
        />
        {children}
      </div>
    </div>
  );
};

export default AuthLayout;
