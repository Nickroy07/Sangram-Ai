# Battle execution

The [battle engine](../app/services/battle_engine.py) defines four rounds. Both participants receive the same prior transcript, so the first response cannot influence the other response within a round. Each round saves two messages and a short excerpt from each. Challenge excerpts reference the previous opposing turn. The first model edits the full exchange into one synthesis. No numerical agreement score is inferred from word overlap.

[BattleService](../app/services/battle_service.py) checks eligibility, reserves quota, checkpoints completed rounds and handles cancellation. The stream service replays persisted message identities. PostgreSQL workers close expired runs without sending requests again.

[Provider review](../GENERATION_HOLD.md) governs the two free routes. Public generation stays disabled. The integration test in [test_free_beta_journey.py](../tests/test_free_beta_journey.py) intercepts all nine calls and checks saved rounds, replay and synthesis without a live account.
