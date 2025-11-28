"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { doc, updateDoc, arrayUnion, getDoc } from "firebase/firestore";
import { db } from "@/firebase";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

const WithdrawPopup = ({ onClose, currentUser, showToast }) => {
  const [step, setStep] = useState(1);
  const [withdrawalType, setWithdrawalType] = useState(""); // "bank" or "crypto"
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [routingNumber, setRoutingNumber] = useState("");
  const [cryptoType, setCryptoType] = useState(""); // "BTC", "ETH", "USDT", etc.
  const [cryptoNetwork, setCryptoNetwork] = useState(""); // Network like ERC20, BEP20, etc.
  const [cryptoWallet, setCryptoWallet] = useState("");
  const [amount, setAmount] = useState("");
  const [walletBalance, setWalletBalance] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const cryptoOptions = [
    {
      value: "BTC",
      label: "Bitcoin (BTC)",
      networks: [{ value: "BTC", label: "Bitcoin Network" }],
    },
    {
      value: "ETH",
      label: "Ethereum (ETH)",
      networks: [{ value: "ERC20", label: "Ethereum Network (ERC20)" }],
    },
    {
      value: "USDT",
      label: "Tether (USDT)",
      networks: [
        { value: "ERC20", label: "Ethereum (ERC20)" },
        { value: "BEP20", label: "Binance Smart Chain (BEP20)" },
        { value: "TRC20", label: "Tron (TRC20)" },
        { value: "POLYGON", label: "Polygon" },
        { value: "ARBITRUM", label: "Arbitrum" },
        { value: "OPTIMISM", label: "Optimism" },
      ],
    },
    {
      value: "USDC",
      label: "USD Coin (USDC)",
      networks: [
        { value: "ERC20", label: "Ethereum (ERC20)" },
        { value: "BEP20", label: "Binance Smart Chain (BEP20)" },
        { value: "POLYGON", label: "Polygon" },
        { value: "ARBITRUM", label: "Arbitrum" },
        { value: "SOLANA", label: "Solana" },
      ],
    },
    {
      value: "BNB",
      label: "BNB (BNB)",
      networks: [
        { value: "BEP2", label: "BNB Beacon Chain (BEP2)" },
        { value: "BEP20", label: "BNB Smart Chain (BEP20)" },
      ],
    },
    {
      value: "XRP",
      label: "Ripple (XRP)",
      networks: [{ value: "XRP", label: "XRP Ledger" }],
    },
    {
      value: "ADA",
      label: "Cardano (ADA)",
      networks: [{ value: "CARDANO", label: "Cardano Network" }],
    },
    {
      value: "SOL",
      label: "Solana (SOL)",
      networks: [{ value: "SOLANA", label: "Solana Network" }],
    },
    {
      value: "DOGE",
      label: "Dogecoin (DOGE)",
      networks: [{ value: "DOGE", label: "Dogecoin Network" }],
    },
    {
      value: "LTC",
      label: "Litecoin (LTC)",
      networks: [{ value: "LTC", label: "Litecoin Network" }],
    },
  ];

  // Get available networks for selected cryptocurrency
  const getAvailableNetworks = () => {
    const selectedCrypto = cryptoOptions.find(
      (crypto) => crypto.value === cryptoType
    );
    return selectedCrypto ? selectedCrypto.networks : [];
  };

  // Reset network when crypto type changes
  useEffect(() => {
    setCryptoNetwork("");
  }, [cryptoType]);

  // Fetch wallet balance when component mounts
  useEffect(() => {
    const fetchWalletBalance = async () => {
      if (!currentUser) return;

      try {
        const userDocRef = doc(db, "users", currentUser.uid);
        const userDocSnap = await getDoc(userDocRef);

        if (userDocSnap.exists()) {
          setWalletBalance(userDocSnap.data().walletBalance || 0);
        }
      } catch (error) {
        console.error("Error fetching wallet balance:", error);
      }
    };

    fetchWalletBalance();
  }, [currentUser]);

  const validateStep1 = () => {
    const newErrors = {};

    if (!withdrawalType) {
      newErrors.withdrawalType = "Please select withdrawal type.";
    }

    if (withdrawalType === "bank") {
      if (!bankName) newErrors.bankName = "Bank name is required.";
      if (!accountNumber)
        newErrors.accountNumber = "Account number is required.";
      else if (!/^\d{0,12}$/.test(accountNumber))
        newErrors.accountNumber = "Account number must be 10–12 digits.";

      if (!routingNumber)
        newErrors.routingNumber = "Routing number is required.";
      else if (!/^\d{9}$/.test(routingNumber))
        newErrors.routingNumber = "Routing number must be exactly 9 digits.";
    }

    if (withdrawalType === "crypto") {
      if (!cryptoType) newErrors.cryptoType = "Please select a cryptocurrency.";

      const availableNetworks = getAvailableNetworks();
      if (availableNetworks.length > 1 && !cryptoNetwork) {
        newErrors.cryptoNetwork = "Please select a network.";
      }

      if (!cryptoWallet) newErrors.cryptoWallet = "Wallet address is required.";
      else if (!/^[a-zA-Z0-9]{25,60}$/.test(cryptoWallet))
        newErrors.cryptoWallet = "Please enter a valid wallet address.";
    }

    if (!amount) {
      newErrors.amount = "Amount is required.";
    } else if (isNaN(amount) || parseFloat(amount) <= 0) {
      newErrors.amount = "Amount must be a valid number greater than 0.";
    } else if (parseFloat(amount) > walletBalance) {
      newErrors.amount = "Insufficient funds. Please enter a lower amount.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (step === 1 && validateStep1()) {
      setStep(2);
    }
  };

  const handleWithdraw = async () => {
    if (!currentUser) {
      toast.error("You must be logged in to withdraw.");
      return;
    }

    if (parseFloat(amount) > walletBalance) {
      toast.error("Insufficient funds for withdrawal.");
      return;
    }

    setLoading(true);

    try {
      const userDocRef = doc(db, "users", currentUser.uid);

      const withdrawalData = {
        type: withdrawalType,
        amount: parseFloat(amount),
        date: new Date().toISOString(),
        status: "pending",
      };

      // Add type-specific data
      if (withdrawalType === "bank") {
        withdrawalData.bankName = bankName;
        withdrawalData.accountNumber = accountNumber;
        withdrawalData.routingNumber = routingNumber;
        withdrawalData.withdrawalMethod = "bank";
      } else if (withdrawalType === "crypto") {
        withdrawalData.cryptoType = cryptoType;
        withdrawalData.cryptoNetwork =
          cryptoNetwork || getAvailableNetworks()[0]?.value;
        withdrawalData.cryptoWallet = cryptoWallet;
        withdrawalData.withdrawalMethod = "crypto";
      }

      // Update user document with withdrawal
      await updateDoc(userDocRef, {
        withdrawals: arrayUnion(withdrawalData),
      });

      showToast(
        "Withdrawal request submitted. Contact customer service for assistance."
      );

      toast.info(
        "Withdrawal request submitted. Contact customer service for assistance.",
        {
          position: "top-right",
          autoClose: 20000,
        }
      );

      onClose();
    } catch (error) {
      console.error("Error processing withdrawal:", error);
      showToast("Withdrawal error...");
      toast.error("Error processing withdrawal. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setWithdrawalType("");
    setBankName("");
    setAccountNumber("");
    setRoutingNumber("");
    setCryptoType("");
    setCryptoNetwork("");
    setCryptoWallet("");
    setAmount("");
    setErrors({});
  };

  const availableNetworks = getAvailableNetworks();

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-lg p-6 max-w-md w-full">
        {step === 1 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <h2 className="text-xl font-semibold text-gray-800 mb-4">
              Withdrawal Method
            </h2>
            <p className="text-gray-500 mb-4">
              Wallet Balance: <strong>${walletBalance.toFixed(2)}</strong>
            </p>

            {/* Withdrawal Type Selection */}
            <div className="mb-6">
              <label className="block text-gray-700 mb-2">
                Select Withdrawal Method
              </label>
              <div className="flex space-x-4">
                <button
                  type="button"
                  onClick={() => setWithdrawalType("bank")}
                  className={`flex-1 py-3 px-4 rounded-lg border-2 transition-all ${
                    withdrawalType === "bank"
                      ? "border-[#142c56] bg-blue-50 text-[#142c56]"
                      : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"
                  }`}
                >
                  Bank Transfer
                </button>
                <button
                  type="button"
                  onClick={() => setWithdrawalType("crypto")}
                  className={`flex-1 py-3 px-4 rounded-lg border-2 transition-all ${
                    withdrawalType === "crypto"
                      ? "border-[#142c56] bg-blue-50 text-[#142c56]"
                      : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"
                  }`}
                >
                  Cryptocurrency
                </button>
              </div>
              {errors.withdrawalType && (
                <p className="text-red-500 text-sm mt-1">
                  {errors.withdrawalType}
                </p>
              )}
            </div>

            {/* Bank Withdrawal Form */}
            {withdrawalType === "bank" && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                transition={{ duration: 0.3 }}
                className="space-y-4"
              >
                <div>
                  <input
                    type="text"
                    placeholder="Bank Name"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full p-2 border border-gray-300 rounded-lg"
                  />
                  {errors.bankName && (
                    <p className="text-red-500 text-sm mt-1">
                      {errors.bankName}
                    </p>
                  )}
                </div>

                <div>
                  <input
                    type="text"
                    placeholder="Account Number (10–12 digits)"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    className="w-full p-2 border border-gray-300 rounded-lg"
                  />
                  {errors.accountNumber && (
                    <p className="text-red-500 text-sm mt-1">
                      {errors.accountNumber}
                    </p>
                  )}
                </div>

                <div>
                  <input
                    type="text"
                    placeholder="Routing Number (9 digits)"
                    value={routingNumber}
                    onChange={(e) => setRoutingNumber(e.target.value)}
                    className="w-full p-2 border border-gray-300 rounded-lg"
                  />
                  {errors.routingNumber && (
                    <p className="text-red-500 text-sm mt-1">
                      {errors.routingNumber}
                    </p>
                  )}
                </div>
              </motion.div>
            )}

            {/* Crypto Withdrawal Form */}
            {withdrawalType === "crypto" && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                transition={{ duration: 0.3 }}
                className="space-y-4"
              >
                <div>
                  <select
                    value={cryptoType}
                    onChange={(e) => setCryptoType(e.target.value)}
                    className="w-full p-2 border border-gray-300 rounded-lg"
                  >
                    <option value="">Select Cryptocurrency</option>
                    {cryptoOptions.map((crypto) => (
                      <option key={crypto.value} value={crypto.value}>
                        {crypto.label}
                      </option>
                    ))}
                  </select>
                  {errors.cryptoType && (
                    <p className="text-red-500 text-sm mt-1">
                      {errors.cryptoType}
                    </p>
                  )}
                </div>

                {/* Network Selection - Only show if multiple networks available */}
                {availableNetworks.length > 1 && (
                  <div>
                    <select
                      value={cryptoNetwork}
                      onChange={(e) => setCryptoNetwork(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-lg"
                    >
                      <option value="">Select Network</option>
                      {availableNetworks.map((network) => (
                        <option key={network.value} value={network.value}>
                          {network.label}
                        </option>
                      ))}
                    </select>
                    {errors.cryptoNetwork && (
                      <p className="text-red-500 text-sm mt-1">
                        {errors.cryptoNetwork}
                      </p>
                    )}
                    <p className="text-xs text-gray-500 mt-1">
                      ⚠️ Ensure you select the correct network to avoid loss of
                      funds
                    </p>
                  </div>
                )}

                {/* Show network info if only one network available */}
                {availableNetworks.length === 1 && cryptoType && (
                  <div className="p-2 bg-gray-50 rounded-lg">
                    <p className="text-sm text-gray-600">
                      <strong>Network:</strong> {availableNetworks[0].label}
                    </p>
                  </div>
                )}

                <div>
                  <input
                    type="text"
                    placeholder="Wallet Address"
                    value={cryptoWallet}
                    onChange={(e) => setCryptoWallet(e.target.value)}
                    className="w-full p-2 border border-gray-300 rounded-lg"
                  />
                  {errors.cryptoWallet && (
                    <p className="text-red-500 text-sm mt-1">
                      {errors.cryptoWallet}
                    </p>
                  )}
                </div>
              </motion.div>
            )}

            {/* Amount Field (Common for both types) */}
            {(withdrawalType === "bank" || withdrawalType === "crypto") && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.3, delay: 0.2 }}
                className="mt-4"
              >
                <input
                  type="number"
                  placeholder="Amount"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-lg"
                />
                {errors.amount && (
                  <p className="text-red-500 text-sm mt-1">{errors.amount}</p>
                )}
              </motion.div>
            )}

            <div className="flex justify-end space-x-4 mt-6">
              <button
                onClick={() => {
                  resetForm();
                  onClose();
                }}
                className="bg-gray-300 text-gray-700 py-2 px-6 rounded-lg hover:bg-gray-400 transition-all"
              >
                Cancel
              </button>
              <button
                onClick={handleNext}
                disabled={!withdrawalType}
                className="bg-[#142c56] text-white py-2 px-6 rounded-lg hover:bg-[#142c56] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <h2 className="text-xl font-semibold text-gray-800 mb-4">
              Confirm Withdrawal
            </h2>
            <div className="space-y-4">
              <p className="text-gray-600">
                <strong>Method:</strong>{" "}
                {withdrawalType === "bank" ? "Bank Transfer" : "Cryptocurrency"}
              </p>

              {withdrawalType === "bank" && (
                <>
                  <p className="text-gray-600">Bank Name: {bankName}</p>
                  <p className="text-gray-600">
                    Account Number: {accountNumber}
                  </p>
                  <p className="text-gray-600">
                    Routing Number: {routingNumber}
                  </p>
                </>
              )}

              {withdrawalType === "crypto" && (
                <>
                  <p className="text-gray-600">Cryptocurrency: {cryptoType}</p>
                  <p className="text-gray-600">
                    Network:{" "}
                    {availableNetworks.find(
                      (net) => net.value === cryptoNetwork
                    )?.label || availableNetworks[0]?.label}
                  </p>
                  <p className="text-gray-600 break-all">
                    Wallet Address: {cryptoWallet}
                  </p>
                </>
              )}

              <p className="text-gray-600">Amount: ${amount}</p>
            </div>
            <div className="flex justify-end space-x-4 mt-6">
              <button
                onClick={() => setStep(1)}
                className="bg-gray-300 text-gray-700 py-2 px-6 rounded-lg hover:bg-gray-400 transition-all"
              >
                Back
              </button>
              <button
                onClick={handleWithdraw}
                disabled={loading}
                className="bg-[#142c56] text-white py-2 px-6 rounded-lg hover:bg-indigo-700 transition-all disabled:opacity-50"
              >
                {loading ? "Processing..." : "Confirm Withdrawal"}
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
};

export default WithdrawPopup;
