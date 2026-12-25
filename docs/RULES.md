# Classic Monopoly Rules Implemented in `@bil/engine`

1. **Board & Turn Flow**: 40 tiles (`0..39`). Starting cash `$1500`, Pass GO salary `$200`, Jail fine `$50`.
2. **Doubles & Jail**:
   - Rolling doubles grants an extra roll (`PRE_ROLL`).
   - Rolling 3 consecutive doubles sends the player directly to Jail (`tile 10`) without collecting GO.
   - In Jail: pay `$50`, use a Get Out of Jail Free card, or roll doubles. On the 3rd failed roll attempt, player must pay `$50` (entering `DEBT_RESOLUTION` if short on cash) and moves by the rolled sum.
3. **Buying & Auctions**:
   - Landing on an unowned street/station/utility enters `AWAITING_BUY_DECISION`.
   - Declining starts an `AUCTION` among all non-bankrupt players starting at `$10` minimum bid (or `$1`+ above highest bid). If all pass, the tile remains unowned.
4. **Rent Calculation**:
   - Mortgaged properties collect `$0` rent.
   - Unimproved street with full color group monopoly collects `2x` base rent.
   - Improved streets collect rent for `1..4` houses or `5` (hotel).
   - Stations: `$25 / $50 / $100 / $200` for `1..4` owned (or `2x` when triggered by Chance card).
   - Utilities: `4x` dice total if 1 owned, `10x` if both owned (or `10x` when triggered by Chance card).
5. **Building, Selling & Mortgaging**:
   - Requires full unmortgaged color group monopoly.
   - **Even Building / Even Selling**: difference between max and min houses in a color group can never exceed 1.
   - **Bank Supply**: `32` houses, `12` hotels. Upgrading 4 houses to a hotel returns 4 houses to the bank and consumes 1 hotel. Selling a hotel requires `4` houses available in the bank (or downgrading evenly if bank has fewer? Engine enforces bank house availability when downgrading from hotel, or full liquidation during bankruptcy).
   - **Mortgage**: Tile must have 0 houses in its entire color group. Pays `50%` of price; unmortgaging costs `110%` of mortgage value (`Math.ceil(mortgageValue * 1.1)`).
6. **Debt & Bankruptcy**:
   - If a player cannot pay rent, tax, or card fee, state enters `DEBT_RESOLUTION`.
   - Player may sell houses (50% value) and mortgage properties (50% value) to raise cash, then `SETTLE_DEBT`, or `DECLARE_BANKRUPTCY`.
   - On bankruptcy to a creditor: remaining cash, properties (preserving mortgage state), and Jail cards transfer to creditor. On bankruptcy to bank: properties return unowned and unmortgaged.
   - Last non-bankrupt player wins (`GAME_OVER`).
