"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { db, auth } from "@/firebase";
import { doc, getDoc, updateDoc, arrayUnion } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { useRouter } from "next/navigation";
import Script from "next/script";

export default function TradingPage() {
  const [balance, setBalance] = useState(1000);
  const [wager, setWager] = useState(100);
  const [duration, setDuration] = useState(5);
  const [isTrading, setIsTrading] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [tradingHistory, setTradingHistory] = useState([]);
  const [winRate, setWinRate] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeSymbol, setActiveSymbol] = useState("BINANCE:BTCUSDT");
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [forceReload, setForceReload] = useState(false);
  const router = useRouter();
  const chartContainerRef = useRef(null);
  const widgetRef = useRef(null);
  const pageLoadedRef = useRef(false);

  // Trading symbols
  const tradingSymbols = [
    { symbol: "BINANCE:BTCUSDT", name: "BTC/USDT" },
    { symbol: "BINANCE:ETHUSDT", name: "ETH/USDT" },
    { symbol: "BINANCE:ADAUSDT", name: "ADA/USDT" },
    { symbol: "BINANCE:DOTUSDT", name: "DOT/USDT" },
    { symbol: "BINANCE:SOLUSDT", name: "SOL/USDT" },
    { symbol: "BINANCE:XRPUSDT", name: "XRP/USDT" },
  ];

  // Force reload on first visit
  useEffect(() => {
    if (!pageLoadedRef.current) {
      pageLoadedRef.current = true;

      // Check if we need to force reload (first visit)
      const hasVisited = sessionStorage.getItem("tradePageVisited");
      if (!hasVisited) {
        sessionStorage.setItem("tradePageVisited", "true");
        window.location.reload();
        return;
      }
    }
  }, []);

  // Track authentication state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
      } else {
        setCurrentUser(null);
        router.push("/login");
      }
    });
    return () => unsubscribe();
  }, [router]);

  // Fetch user data
  useEffect(() => {
    const fetchUserData = async () => {
      if (!currentUser) return;

      try {
        const userDocRef = doc(db, "users", currentUser.uid);
        const userDocSnap = await getDoc(userDocRef);

        if (userDocSnap.exists()) {
          const userData = userDocSnap.data();
          setBalance(userData.walletBalance || 0);
          setTradingHistory(userData.tradingHistory || []);
          calculateWinRate(userData.tradingHistory || []);
        }
      } catch (error) {
        console.error("Error fetching user data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchUserData();
  }, [currentUser]);

  // Initialize TradingView chart when script loads or symbol changes
  useEffect(() => {
    if (scriptLoaded && chartContainerRef.current) {
      initializeChart();
    }
  }, [scriptLoaded, activeSymbol]);

  // Fallback: if script doesn't load in 5 seconds, show manual reload option
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!scriptLoaded) {
        console.log("Script loading timeout - enabling manual reload");
      }
    }, 5000);

    return () => clearTimeout(timer);
  }, [scriptLoaded]);

  const initializeChart = () => {
    if (
      typeof window === "undefined" ||
      !window.TradingView ||
      !chartContainerRef.current
    ) {
      console.log("Chart initialization skipped - missing requirements");
      return;
    }

    // Clean up previous widget
    if (widgetRef.current) {
      try {
        widgetRef.current.remove();
      } catch (error) {
        console.log("Error removing previous widget:", error);
      }
      widgetRef.current = null;
    }

    // Clear container first
    if (chartContainerRef.current) {
      chartContainerRef.current.innerHTML = "";
    }

    // Create new widget with timeout to ensure DOM is ready
    setTimeout(() => {
      try {
        widgetRef.current = new window.TradingView.widget({
          container_id: "tradingview-chart",
          autosize: true,
          symbol: activeSymbol,
          interval: "1",
          timezone: "Etc/UTC",
          theme: "dark",
          style: "1",
          locale: "en",
          toolbar_bg: "#1e1f3a",
          enable_publishing: false,
          allow_symbol_change: true,
          hide_top_toolbar: false,
          hide_legend: false,
          save_image: false,
          studies: [
            "BB@tv-basicstudies",
            "RSI@tv-basicstudies",
            "Volume@tv-basicstudies",
          ],
          show_popup_button: true,
          popup_width: "1000",
          popup_height: "650",
          disabled_features: ["header_widget"],
          enabled_features: ["study_templates"],
          overrides: {
            "paneProperties.background": "#14152f",
            "paneProperties.vertGridProperties.color": "#1e1f3a",
            "paneProperties.horzGridProperties.color": "#1e1f3a",
            "symbolWatermarkProperties.transparency": 90,
            "scalesProperties.textColor": "#AAA",
            "mainSeriesProperties.candleStyle.wickUpColor": "#336854",
            "mainSeriesProperties.candleStyle.wickDownColor": "#7f323f",
          },
          studies_overrides: {
            "volume.volume.color.0": "#7f323f",
            "volume.volume.color.1": "#336854",
            "volume.volume.transparency": 70,
            "volume.volume ma.color": "#FF6B00",
            "volume.volume ma.transparency": 30,
            "volume.volume ma.linewidth": 5,
          },
        });

        console.log("TradingView chart initialized with symbol:", activeSymbol);
      } catch (error) {
        console.error("Error initializing TradingView chart:", error);
        // If chart fails to initialize, allow manual reload
        setForceReload(true);
      }
    }, 100);
  };

  const handleScriptLoad = () => {
    console.log("TradingView script loaded successfully");
    setScriptLoaded(true);
  };

  const handleScriptError = () => {
    console.error("Failed to load TradingView script");
    setScriptLoaded(false);
    setForceReload(true);
  };

  const handleManualReload = () => {
    sessionStorage.removeItem("tradePageVisited");
    window.location.reload();
  };

  const calculateWinRate = (history) => {
    if (history.length === 0) {
      setWinRate(0);
      return;
    }

    const wins = history.filter((trade) => trade.result === "win").length;
    const winPercentage = (wins / history.length) * 100;
    setWinRate(winPercentage);
  };

  const placeTrade = async (direction) => {
    if (isTrading || balance < wager) return;

    setIsTrading(true);
    const newBalance = balance - wager;
    setBalance(newBalance);

    // Simulate trade result (in real app, this would be based on actual market data)
    const isWin = Math.random() > 0.5;
    const result = isWin ? "win" : "loss";
    const payout = isWin ? wager * 2 : 0;
    const finalBalance = isWin ? newBalance + payout : newBalance;

    // Create trade record
    const trade = {
      id: Date.now(),
      direction,
      amount: wager,
      result,
      payout,
      symbol: activeSymbol,
      timestamp: new Date().toISOString(),
      balance: finalBalance,
    };

    try {
      // Update user data in Firebase
      const userDocRef = doc(db, "users", currentUser.uid);
      await updateDoc(userDocRef, {
        walletBalance: finalBalance,
        tradingHistory: arrayUnion(trade),
      });

      // Update local state
      setBalance(finalBalance);
      const updatedHistory = [...tradingHistory, trade];
      setTradingHistory(updatedHistory);
      calculateWinRate(updatedHistory);
    } catch (error) {
      console.error("Error updating trade:", error);
      // Revert balance on error
      setBalance(balance);
    } finally {
      setIsTrading(false);
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}m:${secs
      .toString()
      .padStart(2, "0")}s`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-900 to-gray-800 flex items-center justify-center">
        <div className="flex flex-col items-center">
          <div className="w-16 h-16 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="mt-4 text-gray-300 font-medium">
            Loading trading platform...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#14152f] to-gray-900 text-white">
      {/* TradingView Script */}
      <Script
        src="https://s3.tradingview.com/tv.js"
        strategy="afterInteractive"
        onLoad={handleScriptLoad}
        onError={handleScriptError}
      />

      {/* Header */}
      <header className="flex justify-between items-center p-4 px-6 border-b border-gray-700 bg-[#1c1d38]">
        <button
          onClick={() => router.push("/dashboard")}
          className="flex items-center bg-transparent border-0 text-white hover:bg-[#232541] rounded-lg px-4 py-2 transition-colors"
        >
          <svg className="w-6 mr-2" viewBox="0 0 512 512" fill="currentColor">
            <circle
              cx="256"
              cy="256"
              r="246"
              fill="none"
              stroke="currentColor"
              strokeWidth="20"
            />
            <polyline
              points="333.82 100.37 178.18 256 333.82 411.63"
              fill="none"
              stroke="currentColor"
              strokeWidth="20"
            />
          </svg>
          <span className="font-semibold">Dashboard</span>
        </button>

        {/* Symbol Selector */}
        <div className="flex items-center gap-2">
          <select
            value={activeSymbol}
            onChange={(e) => setActiveSymbol(e.target.value)}
            className="bg-[#1c1d38] border-2 border-[#232541] text-white rounded-lg px-3 py-2 focus:outline-none focus:border-emerald-500"
          >
            {tradingSymbols.map((symbol) => (
              <option key={symbol.symbol} value={symbol.symbol}>
                {symbol.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-4">
          {/* Balance Display */}
          <div className="flex items-center bg-[#1c1d38] border-2 border-[#232541] rounded-full px-4 py-2">
            <svg
              className="w-5 mr-2"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 256 256"
              fill="currentColor"
            >
              <path d="M200 168a48.05 48.05 0 0 1-48 48h-16v16a8 8 0 0 1-16 0v-16h-16a48.05 48.05 0 0 1-48-48a8 8 0 0 1 16 0a32 32 0 0 0 32 32h48a32 32 0 0 0 0-64h-40a48 48 0 0 1 0-96h8V24a8 8 0 0 1 16 0v16h8a48.05 48.05 0 0 1 48 48a8 8 0 0 1-16 0a32 32 0 0 0-32-32h-32a32 32 0 0 0 0 64h40a48.05 48.05 0 0 1 48 48" />
            </svg>
            <span className="font-bold">${balance.toLocaleString()}</span>
          </div>

          {/* History Button */}
          <button
            onClick={() => setShowHistory(true)}
            className="bg-[#e8453a] hover:bg-[#d63c32] text-white p-3 rounded-full transition-colors"
          >
            <svg className="w-5" viewBox="0 0 409.6 409.6" fill="currentColor">
              <path d="M345.6 140.8C374.344 140.888 396.752 163.232 396.8 192C396.8 192 396.8 308 396.8 308C396.744 342.464 368.064 371.144 333.6 371.2C333.6 371.2 101.6 371.2 101.6 371.2C101.6 371.2 92.8 370.368 92.8 370.368C92.8 370.368 85.6 370.368 85.6 370.368C70.072 368.784 53.408 365.232 41.6 354.328C20.808 335.12 21.904 305.16 21.6 279.2C21.6 279.2 20.8 267.2 20.8 267.2C20.8 267.2 20.8 140.8 20.8 140.8C20.8 140.8 21.6 128.8 21.6 128.8C21.6 128.8 21.6 112.8 21.6 112.8C21.6 112.8 22.328 104.8 22.328 104.8C23.752 85.352 27.752 66.008 44 53.216C58.096 42.112 74.808 40.304 92 39.128C92 39.128 100.8 38.4 100.8 38.4C100.8 38.4 144 38.4 144 38.4C144 38.4 239.2 38.4 239.2 38.4C239.2 38.4 248.8 39.232 248.8 39.232C248.8 39.232 256 39.232 256 39.232C272.584 40.912 290.4 45.032 302.264 57.632C313.672 69.744 317.528 86.312 319.168 102.4C319.168 102.4 319.168 109.6 319.168 109.6C319.168 109.6 320 119.2 320 119.2C320 119.2 320 303.2 320 303.2C320.008 307.528 319.912 310.752 322.736 314.384C329.008 322.48 339.912 321.272 344.344 312C345.712 309.144 345.592 306.272 345.6 303.2L345.6 140.8Z" />
            </svg>
          </button>
        </div>
      </header>

      {/* Trading Chart Area */}
      <main className="flex-1 h-[calc(100vh-200px)] bg-[#14152f]">
        {!scriptLoaded && (
          <div className="w-full h-full flex items-center justify-center">
            <div className="text-center">
              <div className="w-16 h-16 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
              <p className="text-gray-300 font-medium">Loading chart...</p>
              {(forceReload || !scriptLoaded) && (
                <button
                  onClick={handleManualReload}
                  className="mt-4 px-6 py-3 bg-[#142c56] hover:bg-[#a7c9da] rounded-lg text-white font-semibold transition-colors"
                >
                  Reload Page to Load Chart
                </button>
              )}
            </div>
          </div>
        )}
        <div
          id="tradingview-chart"
          ref={chartContainerRef}
          className="w-full h-full"
          style={{
            height: "100%",
            width: "100%",
            display: scriptLoaded ? "block" : "none",
          }}
        />
      </main>

      {/* Trading Controls */}
      <footer className="flex justify-between items-center p-6 gap-4 bg-[#1c1d38] border-t border-[#232541]">
        {/* Buy Button */}
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => placeTrade("buy")}
          disabled={isTrading || balance < wager || !scriptLoaded}
          className="flex items-center bg-[#019b6b] hover:bg-[#028a5f] disabled:bg-gray-600 text-white px-8 py-4 rounded-xl font-semibold transition-colors flex-1 justify-center"
        >
          Buy
          <svg
            className="w-5 ml-2"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 256 256"
            fill="currentColor"
          >
            <path d="M 0 168.381 L 66.301 102.065 C 73.447 94.894 85.06 94.894 92.206 102.065 L 128 137.905 L 193.524 72.381 L 176.762 72.381 C 166.663 72.381 158.476 64.194 158.476 54.095 C 158.476 43.996 166.663 35.81 176.762 35.81 L 237.714 35.81 C 247.813 35.81 256 43.996 256 54.095 L 256 115.048 C 256 125.147 247.813 133.333 237.714 133.333 C 227.615 133.333 219.429 125.147 219.429 115.048 L 219.429 98.286 L 140.937 176.792 C 133.791 183.963 122.179 183.963 115.032 176.792 L 79.238 140.952 L 0 220.19" />
          </svg>
        </motion.button>

        {/* Wager Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setWager((prev) => Math.max(10, prev - 10))}
            className="bg-[#232541] hover:bg-[#2a2c4a] text-white w-10 h-10 rounded-full flex items-center justify-center transition-colors"
          >
            -
          </button>
          <div className="bg-[#1c1d38] border-2 border-[#232541] rounded-full px-6 py-3 min-w-20 text-center">
            <span className="font-bold">${wager}</span>
          </div>
          <button
            onClick={() => setWager((prev) => Math.min(balance, prev + 10))}
            className="bg-[#232541] hover:bg-[#2a2c4a] text-white w-10 h-10 rounded-full flex items-center justify-center transition-colors"
          >
            +
          </button>
        </div>

        {/* Duration Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setDuration((prev) => Math.max(5, prev - 5))}
            className="bg-[#232541] hover:bg-[#2a2c4a] text-white w-10 h-10 rounded-full flex items-center justify-center transition-colors"
          >
            -
          </button>
          <div className="bg-[#1c1d38] border-2 border-[#232541] rounded-full px-6 py-3 min-w-32 text-center">
            <span className="font-bold">{formatTime(duration)}</span>
          </div>
          <button
            onClick={() => setDuration((prev) => Math.min(300, prev + 5))}
            className="bg-[#232541] hover:bg-[#2a2c4a] text-white w-10 h-10 rounded-full flex items-center justify-center transition-colors"
          >
            +
          </button>
        </div>

        {/* Sell Button */}
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => placeTrade("sell")}
          disabled={isTrading || balance < wager || !scriptLoaded}
          className="flex items-center bg-[#e8453a] hover:bg-[#d63c32] disabled:bg-gray-600 text-white px-8 py-4 rounded-xl font-semibold transition-colors flex-1 justify-center"
        >
          Sell
          <svg
            className="w-5 ml-2"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 256 256"
            fill="currentColor"
          >
            <path d="M 0 87.619 L 66.301 153.935 C 73.447 161.106 85.06 161.106 92.206 153.935 L 128 118.095 L 193.524 183.619 L 176.762 183.619 C 166.663 183.619 158.476 191.806 158.476 201.905 C 158.476 212.004 166.663 220.19 176.762 220.19 L 237.714 220.19 C 247.813 220.19 256 212.004 256 201.905 L 256 140.952 C 256 130.853 247.813 122.667 237.714 122.667 C 227.615 122.667 219.429 130.853 219.429 140.952 L 219.429 157.714 L 140.937 79.208 C 133.791 72.037 122.179 72.037 115.032 79.208 L 79.238 115.048 L 0 35.81" />
          </svg>
        </motion.button>
      </footer>

      {/* Trading History Modal */}
      <AnimatePresence>
        {showHistory && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-[#1c1d38] rounded-2xl max-w-md w-full max-h-[80vh] overflow-hidden border border-[#232541]"
            >
              <div className="p-6 border-b border-[#232541]">
                <div className="flex justify-between items-center">
                  <h2 className="text-2xl font-bold">Trading History</h2>
                  <button
                    onClick={() => setShowHistory(false)}
                    className="text-gray-400 hover:text-white transition-colors"
                  >
                    <svg
                      className="w-6"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path
                        fill="none"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeWidth="1"
                        d="M6 18L18 6m0 12L6 6"
                      />
                    </svg>
                  </button>
                </div>
              </div>

              <div className="p-6 overflow-y-auto max-h-96">
                {tradingHistory.length > 0 ? (
                  <div className="space-y-3">
                    {tradingHistory
                      .slice()
                      .reverse()
                      .map((trade) => (
                        <div
                          key={trade.id}
                          className={`p-4 rounded-lg border ${
                            trade.result === "win"
                              ? "bg-green-900/20 border-green-500"
                              : "bg-red-900/20 border-red-500"
                          }`}
                        >
                          <div className="flex justify-between items-center">
                            <div>
                              <span
                                className={`font-bold ${
                                  trade.direction === "buy"
                                    ? "text-green-400"
                                    : "text-red-400"
                                }`}
                              >
                                {trade.direction.toUpperCase()}
                              </span>
                              <span className="text-gray-400 ml-2">
                                ${trade.amount}
                              </span>
                              <div className="text-sm text-gray-400">
                                {trade.symbol}
                              </div>
                            </div>
                            <div className="text-right">
                              <span
                                className={`font-bold ${
                                  trade.result === "win"
                                    ? "text-green-400"
                                    : "text-red-400"
                                }`}
                              >
                                {trade.result.toUpperCase()}
                              </span>
                              <div className="text-sm text-gray-400">
                                {new Date(trade.timestamp).toLocaleDateString()}
                              </div>
                              <div className="text-sm">
                                {trade.result === "win"
                                  ? `+$${trade.payout}`
                                  : `-$${trade.amount}`}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-400">
                    No trading history yet
                  </div>
                )}
              </div>

              <div className="p-6 border-t border-[#232541]">
                <div className="flex justify-between items-center">
                  <span className="text-gray-400">Win Rate</span>
                  <span className="text-xl font-bold text-green-400">
                    {winRate.toFixed(1)}%
                  </span>
                </div>
                <button
                  onClick={() => setShowHistory(false)}
                  className="w-full mt-4 bg-[#232541] hover:bg-[#2a2c4a] text-white py-3 rounded-lg transition-colors"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
