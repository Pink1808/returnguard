import api from "../../services/api"; // import api helper

const DataExportCard = () => {
  const downloadFile = async (format) => {
    try {
      const response = await api.get(`/analytics/returns/export?format=${format}`, {
        responseType: "blob", // receive file as blob
      });

      const blob = new Blob([response.data]); // create downloadable blob
      const url = window.URL.createObjectURL(blob); // generate browser object URL
      const a = document.createElement("a"); // create temporary link
      a.href = url; // set blob URL
      a.download = format === "xlsx" ? "returnguard-returns.xlsx" : "returnguard-returns.csv"; // file name
      document.body.appendChild(a); // attach link
      a.click(); // trigger download
      a.remove(); // cleanup
      window.URL.revokeObjectURL(url); // release memory
    } catch {
      alert("Could not export return data."); // show export error
    }
  };

  return (
    <section className="app-card p-6">
      <div className="mb-5">
        <h2 className="text-2xl font-bold text-white">Data Export Engine</h2>
        <p className="mt-2 text-zinc-400">
          Export return records in CSV or Excel format for reporting, analysis, and presentation use.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          onClick={() => downloadFile("csv")}
          className="rounded-2xl bg-zinc-800 px-5 py-3 font-semibold text-white ring-1 ring-zinc-700 hover:bg-zinc-700"
        >
          Export CSV
        </button>

        <button
          onClick={() => downloadFile("xlsx")}
          className="rounded-2xl bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700"
        >
          Export Excel
        </button>
      </div>
    </section>
  );
};

export default DataExportCard; // export component