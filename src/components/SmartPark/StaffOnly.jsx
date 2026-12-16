import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import StaffLogin from "@/components/SmartPark/StaffLogin";
import { getStaff, onStaffChange, refreshStaff } from "@/lib/staffAuth";

// A page for signed-in staff only (the simulators and demos); others see the staff sign-in.
export default function StaffOnly({ children }) {
  const navigate = useNavigate();
  const [me, setMe] = useState(() => getStaff());
  useEffect(() => { refreshStaff(); return onStaffChange(setMe); }, []);
  return me ? children : <StaffLogin onBack={() => navigate("/")} />;
}
