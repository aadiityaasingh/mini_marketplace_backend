import Product from "../models/product.js";
import logger from "../utils/logger.js";

// Campus-specific keywords and semester essential mappings for RISU
const SEMESTER_KITS = {
  firstYearBTech: [
    "Mini Drafter & Drawing Board",
    "Engineering Graphics Roller Scale & Instruments",
    "White Lab / Workshop Apron",
    "Scientific Calculator (Casio fx-991EX / fx-991CW)",
    "Engineering Mathematics (B.S. Grewal)",
    "Engineering Physics / Chemistry Reference Books",
  ],
  pharmacy: [
    "Full-Sleeve White Laboratory Coat",
    "Dissecting & Zoology Kit",
    "Pharmacognosy Practical Files",
    "Pharmaceutics Reference Textbooks",
  ],
  hostelers: [
    "Room Air Cooler (Desert / Personal)",
    "Campus Commuter Cycle",
    "Study Table Lamp & Extension Cord",
    "Mattress, Bucket & Hangers",
  ],
};

const SAFE_MEETUP_SPOTS = [
  "Central Library Entrance (Rungta Campus)",
  "Student Food Court & Central Cafeteria",
  "Main Academic Block Foyer (CS/Engineering)",
  "Main Gate Security Plaza (Kohka-Kurud Road)",
];

/**
 * Searches MongoDB for active listings related to extracted keywords
 */
const findMatchingProducts = async (queryText) => {
  try {
    const rawTokens = (queryText || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3);

    // Stop words that shouldn't trigger product search
    const stopWords = new Set([
      "the", "and", "for", "with", "that", "this", "from", "have", "want", "need",
      "what", "when", "where", "which", "will", "would", "could", "should", "some",
      "give", "tell", "show", "find", "look", "good", "best", "cheap", "fair", "price",
      "cost", "sell", "help", "much", "risu", "rungta", "college", "campus", "bhilai",
      "student", "please", "item", "items", "thing", "things"
    ]);

    const keywords = rawTokens.filter((w) => !stopWords.has(w));
    if (keywords.length === 0) return [];

    const regexArray = keywords.map((kw) => ({
      $or: [
        { title: { $regex: kw, $options: "i" } },
        { description: { $regex: kw, $options: "i" } },
        { category: { $regex: kw, $options: "i" } },
      ],
    }));

    const products = await Product.find({
      status: "active",
      $or: regexArray,
    })
      .select("title price category condition images location listingType createdAt")
      .sort({ createdAt: -1 })
      .limit(4)
      .lean();

    return products;
  } catch (err) {
    logger.error("Error searching matching products for bot:", err);
    return [];
  }
};

/**
 * Intelligent deterministic response engine for RISU campus queries
 */
const generateCampusRuleResponse = (query, products) => {
  const text = query.toLowerCase();

  // 1. Greetings
  if (/^(hi|hello|hey|namaste|hola|good morning|good afternoon|good evening|sup|yo)\b/i.test(text.trim())) {
    return {
      reply: `Hello there! 🎓 I am your **RISU Campus Assistant** for Rungta International Skills University, Bhilai.\n\nI can help you with:\n• Finding course essentials (drafters, aprons, calculators, cycles)\n• Safe campus meetup locations\n• Fair price estimates for used gear\n• Browsing active student listings\n\nWhat can I help you find or check today?`,
    };
  }

  // 2. Price Valuation & Estimator
  if (
    text.includes("price") ||
    text.includes("rate") ||
    text.includes("cost") ||
    text.includes("how much") ||
    text.includes("value") ||
    text.includes("worth") ||
    text.includes("depreciation")
  ) {
    return {
      reply: `💰 **RISU Fair Price Valuation Guide:**\n\nWhen buying or selling second-hand campus items:\n• **Used 1 Semester (Like-New):** 50% – 60% of original MRP\n• **Used 1–2 Years (Good/Fair):** 35% – 45% of original MRP\n• **Mini Drafters:** ₹250 – ₹450 (MRP ~₹800)\n• **Workshop Apron / Lab Coat:** ₹120 – ₹200 (MRP ~₹400)\n• **Campus Bicycles:** ₹1,500 – ₹3,500 (depends on tyres & gears)\n• **Room Coolers:** ₹1,200 – ₹2,400\n\nPricing items within these ranges guarantees a fast deal with fellow juniors!`,
    };
  }

  // 3. Safety / Meetup Guidelines
  if (
    text.includes("safe") ||
    text.includes("safety") ||
    text.includes("meetup") ||
    text.includes("meet") ||
    text.includes("spot") ||
    text.includes("scam") ||
    text.includes("fraud") ||
    text.includes("handover") ||
    text.includes("police") ||
    text.includes("rules")
  ) {
    return {
      reply: `🛡️ **RISU Campus Safety & Exchange Guidelines:**\n\n1. **Meet Only in Public Campus Areas:**\n   - ${SAFE_MEETUP_SPOTS.join("\n   - ")}\n2. **Physical Inspection First:** Test cycles, calculators, and check book editions in daylight before paying.\n3. **UPI on Handshake Only:** Never transfer advance token money, scan unverified WhatsApp QR codes, or share OTPs.\n4. **Report Suspicious Behavior:** You can report any suspicious listing or user directly to campus admins via the listing options.`,
    };
  }

  // 4. 1st Year / Semester / B.Tech / Pharmacy Essentials
  if (
    text.includes("1st year") ||
    text.includes("first year") ||
    text.includes("semester") ||
    text.includes("freshman") ||
    text.includes("b.tech") ||
    text.includes("btech") ||
    text.includes("cse") ||
    text.includes("drafter") ||
    text.includes("apron") ||
    text.includes("kit") ||
    text.includes("pharmacy")
  ) {
    let reply = `🎒 **Essential Gear for RISU Students:**\n\n`;
    reply += `• **B.Tech 1st Year (All Branches):**\n  - Mini Drafter & Sheet Holder\n  - White Workshop / Lab Apron\n  - Casio fx-991EX/CW Scientific Calculator\n  - Roller scale & drawing instruments\n\n`;
    reply += `• **Pharmacy (B.Pharm):**\n  - Full-sleeve white lab coat\n  - Dissecting kit & practical observation manuals\n\n`;
    reply += `• **Hostel Living:** Room cooler, table lamp, and a bicycle for commuting between Kohka & Kurud wings.\n\n`;

    if (products.length > 0) {
      reply += `Good news! There are active listings available on campus right now related to your search. Take a look below:`;
    } else {
      reply += `Tip: If you don't see what you need below, you can create a **Wanted Request** in the top navigation so seniors can contact you directly!`;
    }

    return { reply };
  }

  // 5. Cycles & Hostel Needs
  if (
    text.includes("cycle") ||
    text.includes("cooler") ||
    text.includes("hostel") ||
    text.includes("bed") ||
    text.includes("mattress") ||
    text.includes("table")
  ) {
    let reply = `🚲 **Campus Mobility & Hostel Essentials:**\n\n`;
    reply += `Commuting between Kohka Campus (Boys Hostel 1) and Kurud Wing (Boys Hostel 2) is easiest with a bicycle. During summer, room desert coolers are in very high demand.\n\n`;

    if (products.length > 0) {
      reply += `Here are the active items matching your search on campus:`;
    } else {
      reply += `There are currently no active cycle/cooler listings matching that exact term. Feel free to check the 'Hostel Essentials' category or post a wanted request!`;
    }

    return { reply };
  }

  // 6. Generic Product Matches or Fallback
  if (products.length > 0) {
    return {
      reply: `I found **${products.length} active campus listing(s)** related to "${query}" at Rungta University. You can view details or chat with the sellers directly below:`,
    };
  }

  // 7. General catch-all
  return {
    reply: `I'm here to help you navigate the **RISU Campus Marketplace**! 🎓\n\nTry asking me:\n• *"What books and drafter do I need for 1st-year B.Tech?"*\n• *"Find me cycles under ₹2500"*\n• *"What is a fair price for a used Casio calculator?"*\n• *"What are safe meetup spots on Kohka-Kurud campus?"*\n\nYou can also browse categories or post a student request from the top bar!`,
  };
};

/**
 * Controller: Handles incoming chatbot messages
 * POST /api/bot/chat
 */
export const handleBotChat = async (req, res) => {
  try {
    const { message, history } = req.body;

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Message text is required.",
      });
    }

    const trimmedMessage = message.trim().slice(0, 500);

    // 1. Search matching products from live MongoDB catalog
    const matchedProducts = await findMatchingProducts(trimmedMessage);

    const apiKey = process.env.GEMINI_API_KEY;

    // 2. If Gemini API Key is available, attempt AI completion
    if (apiKey) {
      try {
        const productContext = matchedProducts.length
          ? matchedProducts
              .map(
                (p, idx) =>
                  `[${idx + 1}] Title: "${p.title}", Price: ₹${p.price}, Condition: ${p.condition}, Category: ${p.category}, Location: "${p.location || "RISU Campus"}"`
              )
              .join("\n")
          : "None currently listed matching this exact keyword.";

        const systemPrompt = `You are "RISU Assistant", the friendly, knowledgeable AI concierge for the Rungta International Skills University (RISU) Campus Marketplace in Bhilai, Chhattisgarh.
Your mission is to help Rungta students buy, sell, discover course essentials (B.Tech, Pharmacy, BCA, Management), price used items fairly, and transact safely on campus.

Campus Context:
- Institution: Rungta International Skills University (RISU), Bhilai, Chhattisgarh (Kohka-Kurud Road).
- Safe Handover Spots: Central Library entrance, Student Food Court & Cafeteria, Main Academic Block, Main Gate Security Plaza.
- Common Student Gear: Mini drafters, roller scales, workshop aprons, Casio fx-991 calculators, lab coats, cycles, desert coolers.
- Safety Rule: Always meet in daylight on campus. Inspect item before payment. UPI only on physical handoff. Never pay advance tokens.

Live Matching Marketplace Listings (from MongoDB):
${productContext}

Guidelines:
- Keep responses friendly, concise, encouraging, and campus-tailored.
- If relevant matching products exist above, mention them naturally and invite the student to check the cards below.
- If none exist, suggest creating a Wanted Request or checking relevant categories.
- Format with clean markdown bullet points where appropriate.`;

        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 6000);

        const geminiRes = await fetch(geminiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  { text: systemPrompt },
                  { text: `User Question: ${trimmedMessage}` },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 500,
            },
          }),
        });

        clearTimeout(timeout);

        if (geminiRes.ok) {
          const data = await geminiRes.json();
          const replyText =
            data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

          if (replyText) {
            return res.status(200).json({
              success: true,
              reply: replyText,
              products: matchedProducts,
              source: "gemini",
            });
          }
        } else {
          logger.warn(`Gemini API returned status ${geminiRes.status}, falling back to campus rule engine.`);
        }
      } catch (geminiError) {
        logger.warn("Gemini call failed or timed out, using campus rule engine:", geminiError.message);
      }
    }

    // 3. Fallback to our intelligent deterministic campus engine
    const { reply } = generateCampusRuleResponse(trimmedMessage, matchedProducts);

    return res.status(200).json({
      success: true,
      reply,
      products: matchedProducts,
      source: "campus_engine",
    });
  } catch (error) {
    logger.error("Chatbot handler error:", error);
    return res.status(500).json({
      success: false,
      message: "An error occurred while processing your request. Please try again.",
    });
  }
};
