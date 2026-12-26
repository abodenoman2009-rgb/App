#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintFunctionLibrary.h"
#include "IbbGeoProjection.generated.h"

/**
 * WGS84 (Lat/Lon) <-> Unreal Engine local centimeter coordinate transform
 * anchored at central Ibb City, Yemen (13.9667 N, 44.1667 E).
 */
UCLASS()
class IBBCITYDRIVE_API UIbbGeoProjection : public UBlueprintFunctionLibrary
{
    GENERATED_BODY()

public:
    static constexpr double OriginLat = 13.9667;
    static constexpr double OriginLon = 44.1667;
    static constexpr double OriginElevationM = 2050.0;
    static constexpr double MetersPerDegLat = 110640.0;
    static constexpr double MetersPerDegLon = 108100.0;

    /** Convert WGS84 coordinates (and optional elevation in meters) to UE world location (cm). */
    UFUNCTION(BlueprintPure, Category = "Ibb|GIS")
    static FVector LatLonToUnrealCm(double Latitude, double Longitude, double ElevationMeters = 2050.0);

    /** Convert UE world location (cm) back to WGS84 Latitude/Longitude. */
    UFUNCTION(BlueprintPure, Category = "Ibb|GIS")
    static FVector2D UnrealCmToLatLon(const FVector& WorldLocationCm);
};
