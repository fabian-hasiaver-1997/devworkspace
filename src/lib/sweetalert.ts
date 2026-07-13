import Swal from "sweetalert2";

// Configure standard dark theme options for SweetAlert2 to match our DEVWORKSPACE style
export const showSuccessAlert = (title: string, text?: string) => {
  return Swal.fire({
    title,
    text,
    icon: "success",
    background: "#111827", // gray-900
    color: "#f3f4f6", // gray-100
    confirmButtonColor: "#4f46e5", // indigo-600
    customClass: {
      popup: "border border-gray-800 rounded-2xl",
      title: "text-white font-black tracking-tight",
      htmlContainer: "text-gray-400 text-xs",
      confirmButton: "px-5 py-2.5 rounded-xl font-semibold text-xs transition duration-150 shadow-lg shadow-indigo-600/15"
    }
  });
};

export const showErrorAlert = (title: string, text?: string) => {
  return Swal.fire({
    title,
    text,
    icon: "error",
    background: "#111827",
    color: "#f3f4f6",
    confirmButtonColor: "#4f46e5",
    customClass: {
      popup: "border border-gray-800 rounded-2xl",
      title: "text-white font-black tracking-tight",
      htmlContainer: "text-gray-400 text-xs",
      confirmButton: "px-5 py-2.5 rounded-xl font-semibold text-xs transition duration-150 shadow-lg shadow-indigo-600/15"
    }
  });
};

export const showWarningAlert = (title: string, text?: string) => {
  return Swal.fire({
    title,
    text,
    icon: "warning",
    background: "#111827",
    color: "#f3f4f6",
    confirmButtonColor: "#4f46e5",
    customClass: {
      popup: "border border-gray-800 rounded-2xl",
      title: "text-white font-black tracking-tight",
      htmlContainer: "text-gray-400 text-xs",
      confirmButton: "px-5 py-2.5 rounded-xl font-semibold text-xs transition duration-150 shadow-lg shadow-indigo-600/15"
    }
  });
};

export const showConfirmAlert = (title: string, text: string, confirmButtonText = "Confirmar") => {
  return Swal.fire({
    title,
    text,
    icon: "question",
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText: "Cancelar",
    background: "#111827",
    color: "#f3f4f6",
    confirmButtonColor: "#4f46e5",
    cancelButtonColor: "#374151", // gray-700
    customClass: {
      popup: "border border-gray-800 rounded-2xl",
      title: "text-white font-black tracking-tight",
      htmlContainer: "text-gray-400 text-xs",
      confirmButton: "px-5 py-2.5 rounded-xl font-semibold text-xs transition duration-150 shadow-lg shadow-indigo-600/15 mr-2",
      cancelButton: "px-5 py-2.5 rounded-xl font-semibold text-xs transition duration-150"
    }
  });
};

export default Swal;
