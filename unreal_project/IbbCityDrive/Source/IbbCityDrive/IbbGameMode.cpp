#include "IbbGameMode.h"
#include "IbbVehiclePawn.h"

AIbbGameMode::AIbbGameMode()
{
    DefaultPawnClass = AIbbVehiclePawn::StaticClass();
}

void AIbbGameMode::StartRaceCountdown(int32 Seconds)
{
    UE_LOG(LogTemp, Log, TEXT("IBB CITY DRIVE: Race countdown started (%d seconds)."), Seconds);
}
